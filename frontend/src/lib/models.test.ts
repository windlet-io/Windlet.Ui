import { describe, expect, it } from 'vitest';
import type { ModelScore, ModelScorer, ModelServer, Order } from './apiTypes';
import { byScore, evalDefaultOf, heldOutOf, holdsScore, measureOf, percentOf, rankOf, scaleOf, sharedMeasure, scoreArgs, scoreOn, scorerFor, shareOf, argsOf, CHAT_MESSAGES_MAX, loadableOf, loadNamesOf, modelsOfOutputs, serverFor, CHAT_SENT_BYTES_MAX, type ChatMessage, chatOf, cutText, endedLoadsOf, endedUnasked, endpointFault, fileOf, historyToSend, holdsLoad, isOrderOutput, loadedOf, modelsOfOrder, modelsOfStorage, placedEnded, placedOver, placing, replyOf, sentBytes, withOutput } from './models';

const ORDER = '3f2a0c1e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';

const server: ModelServer = {
	name: 'couch-gpt',
	title: 'couch GPT',
	description: 'Loads a couch checkpoint.',
	image: `ghcr.io/x/couch-serve@sha256:${'a'.repeat(64)}`,
	loads: 'checkpoint.pt',
	args: ['--checkpoint', '{file}'],
	port: 8080,
	deadline_seconds: 1800,
	disk_bytes: 2 * 1024 ** 3,
	contract: '1.0'
};

function order(over: Partial<Order>): Order {
	return {
		job: null,
		order: ORDER,
		cloud: 'c',
		size: null,
		phase: 'ended',
		attempt: 1,
		queued_at: '2026-11-13T14:00:00Z',
		started_at: '2026-11-13T14:01:00Z',
		ended_at: '2026-11-13T14:10:00Z',
		outcome: 'finished',
		reason: null,
		deadline_seconds: 7200,
		receipt: null,
		output_state: 'stored',
		...over
	};
}

describe('models', () => {
	it('loads a file by a server whose contract the page speaks, never by one of another version or none, on the Output card as on the Models tab', () => {
		const later = { ...server, name: 'later', loads: 'model.gguf', contract: '2.0' };
		const unversioned = { ...server, name: 'unversioned', loads: 'old.pt', contract: null };
		const files = [{ path: 'checkpoint.pt' }, { path: 'model.gguf' }, { path: 'old.pt' }];
		expect(loadableOf([server, later, unversioned], files)).toEqual(['checkpoint.pt']);
		expect(serverFor([later], 'model.gguf')).toBeNull();
		expect(modelsOfStorage([server, later, unversioned], [{ key: 'm/model.gguf', bytes: 1, stored_at: '2026-11-24T10:00:00Z' }, { key: 'm/old.pt', bytes: 1, stored_at: '2026-11-24T10:00:00Z' }])).toEqual([]);
	});

	it('finds a file a server loads in an order output, nested or not, and nothing else', () => {
		const files = [
			{ path: 'checkpoint.pt', bytes: 40, name: 'Shakespeare, small', named: 'own' as const },
			{ path: 'losses.json', bytes: 2 },
			{ path: 'runs/best/checkpoint.pt', bytes: 41 }
		];
		expect(modelsOfOrder([server], order({}), files)).toEqual([
			{ source: 'order', order: ORDER, key: `orders/${ORDER}/`, path: 'checkpoint.pt', bytes: 40, at: '2026-11-13T14:10:00Z', server: 'couch-gpt', name: 'Shakespeare, small', named: 'own' },
			{ source: 'order', order: ORDER, key: `orders/${ORDER}/`, path: 'runs/best/checkpoint.pt', bytes: 41, at: '2026-11-13T14:10:00Z', server: 'couch-gpt', name: 'runs/best/checkpoint.pt', named: 'made' }
		]);
		expect(modelsOfOrder([], order({}), files)).toEqual([]);
	});

	it('finds an uploaded file by its name', () => {
		const objects = [
			{ key: 'playground/checkpoint.pt', bytes: 9, stored_at: '2026-11-12T10:00:00Z' },
			{ key: 'playground/shakespeare.txt', bytes: 1, stored_at: '2026-11-12T10:00:00Z' }
		];
		expect(modelsOfStorage([server], objects)).toEqual([{ source: 'upload', order: null, key: 'playground/checkpoint.pt', path: 'playground/checkpoint.pt', bytes: 9, at: '2026-11-12T10:00:00Z', server: 'couch-gpt', name: 'playground/checkpoint.pt', named: 'key' }]);
	});

	it('asks get-storage for the file names the servers this page speaks load, each a name and at most 16 (Windlet.Ui#220)', () => {
		const named = (loads: string, contract: string | null = '1.0') => ({ ...server, loads, contract });
		expect(loadNamesOf([server, named('checkpoint.pt'), named('model.gguf'), named('old.pt', null), named('a/b.pt'), named('..')])).toEqual({ names: ['checkpoint.pt', 'model.gguf'], cut: false });
		expect(loadNamesOf([server, named('a,b.gguf')])).toEqual({ names: ['checkpoint.pt'], cut: true });
		for (const spaced of [' model.gguf', 'model.gguf\u0085', '\uFEFFmodel.gguf', '\u0085']) expect(loadNamesOf([server, named(spaced)])).toEqual({ names: ['checkpoint.pt'], cut: true });
		expect(loadNamesOf(Array.from({ length: 16 }, (_, i) => named(String(i).padStart(2, '0').padEnd(256, 'm')))).names.join(',')).toHaveLength(16 * 257 - 1);
		expect(loadNamesOf([server, named(`${'m'.repeat(257)}.pt`)]).cut).toBe(true);
		const many = loadNamesOf(Array.from({ length: 17 }, (_, i) => named(`m${i}.pt`)));
		expect(many.names).toHaveLength(16);
		expect(many.cut).toBe(true);
	});

	it("finds the models in the newest finished orders' listed outputs, and is not whole when an output is unlisted or cut", () => {
		const a = order({ order: 'a' });
		const files = [{ path: 'checkpoint.pt', bytes: 40 }];
		expect(modelsOfOutputs([server], [a], [{ order: 'a', files, files_truncated: false }])).toEqual({ models: modelsOfOrder([server], a, files), whole: true });
		expect(modelsOfOutputs([server], [a], [{ order: 'a', files, files_truncated: true }]).whole).toBe(false);
		expect(modelsOfOutputs([server], [a], [])).toEqual({ models: [], whole: false });
		expect(modelsOfOutputs([server], [a, order({ order: 'b', outcome: 'failed' })], [{ order: 'a', files, files_truncated: false }]).whole).toBe(true);
	});

	it('reads only finished orders whose output is stored', () => {
		const orders = [order({ order: 'a' }), order({ order: 'b', outcome: 'failed' }), order({ order: 'c', output_state: 'pending' }), order({ order: 'd', phase: 'running', outcome: null })];
		expect(withOutput(orders).map((o) => o.order)).toEqual(['a']);
	});

	it('takes the newest order with a port that has not ended as the loaded model', () => {
		const orders = [order({ order: 'a', phase: 'ended', port: 8080 }), order({ order: 'b', phase: 'running', port: null }), order({ order: 'c', phase: 'pulling', port: 8080 }), order({ order: 'd', phase: 'running', port: 8080 })];
		expect(loadedOf(orders)?.order).toBe('c');
		expect(loadedOf([order({})])).toBeNull();
	});

	it('names the file under /input and fills the server args with it', () => {
		const fromOrder = fileOf({ source: 'order', order: ORDER, key: `orders/${ORDER}/`, path: 'runs/checkpoint.pt' });
		expect(fromOrder).toBe(`/input/orders/${ORDER}/runs/checkpoint.pt`);
		expect(fileOf({ source: 'upload', order: null, key: 'playground/checkpoint.pt', path: 'playground/checkpoint.pt' })).toBe('/input/playground/checkpoint.pt');
		expect(argsOf(server, fromOrder)).toEqual(['--checkpoint', fromOrder]);
	});

	it('knows an order output key', () => {
		expect(isOrderOutput(`orders/${ORDER}/`)).toBe(true);
		expect(isOrderOutput(`orders/${ORDER}`)).toBe(false);
		expect(isOrderOutput(`orders/${ORDER}/checkpoint.pt`)).toBe(false);
		expect(isOrderOutput('orders/x/')).toBe(false);
	});

	it('takes an endpoint only when it is an address named by the order', () => {
		expect(endpointFault(`https://${ORDER}.run.windlet.io`, ORDER, 'run.windlet.io')).toBeNull();
		expect(endpointFault(`http://${ORDER}.run.test:8080`, ORDER)).toBeNull();
		expect(endpointFault('https://other.run.windlet.io', ORDER)).not.toBeNull();
		expect(endpointFault(`ftp://${ORDER}.run.windlet.io`, ORDER)).not.toBeNull();
		expect(endpointFault(`https://u:p@${ORDER}.run.windlet.io`, ORDER)).not.toBeNull();
		expect(endpointFault(`https://${ORDER}.run.windlet.io/?x=1`, ORDER)).not.toBeNull();
		expect(endpointFault('not a url', ORDER)).not.toBeNull();
	});

	it('takes a chat with the last message the person wrote and settings in range', () => {
		const body = { order: ORDER, messages: [{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Yo' }, { role: 'user', content: 'Again' }], max_tokens: 500, temperature: 0.8, top_k: 40, extra: 1 };
		expect(chatOf(body)).toEqual({ order: ORDER, messages: body.messages, max_tokens: 500, temperature: 0.8, top_k: 40 });
	});

	it.each([
		[null],
		[{ order: 'x', messages: [{ role: 'user', content: 'a' }], max_tokens: 1, temperature: 1, top_k: 1 }],
		[{ order: ORDER, messages: [], max_tokens: 1, temperature: 1, top_k: 1 }],
		[{ order: ORDER, messages: [{ role: 'system', content: 'a' }], max_tokens: 1, temperature: 1, top_k: 1 }],
		[{ order: ORDER, messages: [{ role: 'assistant', content: 'a' }], max_tokens: 1, temperature: 1, top_k: 1 }],
		[{ order: ORDER, messages: [{ role: 'user', content: '  ' }], max_tokens: 1, temperature: 1, top_k: 1 }],
		[{ order: ORDER, messages: [{ role: 'user', content: 'a'.repeat(8001) }], max_tokens: 1, temperature: 1, top_k: 1 }],
		[{ order: ORDER, messages: [{ role: 'user', content: 'a' }], max_tokens: 2001, temperature: 1, top_k: 1 }],
		[{ order: ORDER, messages: [{ role: 'user', content: 'a' }], max_tokens: 1.5, temperature: 1, top_k: 1 }],
		[{ order: ORDER, messages: [{ role: 'user', content: 'a' }], max_tokens: 1, temperature: 2.1, top_k: 1 }],
		[{ order: ORDER, messages: [{ role: 'user', content: 'a' }], max_tokens: 1, temperature: 1, top_k: 0 }]
	])('refuses a chat that is not one: %j', (body) => {
		expect(typeof chatOf(body)).toBe('string');
	});

	it('reads the reply of an OpenAI chat completion', () => {
		expect(replyOf({ choices: [{ message: { role: 'assistant', content: 'To be' } }] })).toBe('To be');
		expect(replyOf({ choices: [] })).toBeNull();
		expect(replyOf(null)).toBeNull();
	});
});

describe('a model scored on one file (Windlet.Ui#253)', () => {
	const scorer: ModelScorer = { name: 'couch-score', title: 'Score', description: 'd', image: 'i', loads: 'checkpoint.pt', args: ['--model', '{file}', '--eval-data-path', '{eval}', '--held-out', '0.1', '--output-dir', '/output'], deadline_seconds: 1800, disk_bytes: 1, measures: [{ name: 'bits_per_byte', title: 'Bits per byte', description: 'd', better: 'lower' }], contract: '1.0' };
	const model = { source: 'order' as const, order: 'o1', key: 'orders/o1/', path: 'run/checkpoint.pt' };
	const upload = { source: 'upload' as const, order: null, key: 'models/mine.pt', path: 'models/mine.pt' };
	const score = (over: Partial<ModelScore>): ModelScore => ({ order: 's', scorer: 'couch-score', model_order: 'o1', model_path: 'run/checkpoint.pt', model_key: null, eval_key: 'shakespeare.txt', held_out: 0.1, phase: 'ended', outcome: 'finished', queued_at: '', ended_at: '2026-12-06T10:00:00Z', measures: { bits_per_byte: 2 }, ...over });
	const scale = { evalKey: 'shakespeare.txt', heldOut: 0.1 };

	it('scores a file only with a scorer that names both files once and a score with a better way', () => {
		expect(scorerFor([scorer], 'run/checkpoint.pt')).toBe(scorer);
		expect(scorerFor([scorer], 'run/adapter.json')).toBeNull();
		expect(scorerFor([{ ...scorer, args: ['--model', '{file}'] }], 'checkpoint.pt')).toBeNull();
		expect(scorerFor([{ ...scorer, measures: [{ ...scorer.measures[0]!, better: null }] }], 'checkpoint.pt')).toBeNull();
		expect(scorerFor([{ ...scorer, args: ['--model', '{file}', '--eval-data-path', '{eval}'] }], 'checkpoint.pt')).toBeNull();
	});

	it('keeps the share a score was made on through the percent the page shows', () => {
		for (const share of [0.1, 0.125, 0.075, 0.3, 1, 0.07]) expect(shareOf(percentOf(share))).toBe(share);
		expect(shareOf(10)).toBe(0.1);
	});

	it('sends the model, the evaluation file under /input and the share in place of the default', () => {
		expect(scoreArgs(scorer, '/input/orders/o1/run/checkpoint.pt', { evalKey: 'data/eval.txt', heldOut: 0.25 })).toEqual(['--model', '/input/orders/o1/run/checkpoint.pt', '--eval-data-path', '/input/data/eval.txt', '--held-out', '0.25', '--output-dir', '/output']);
		expect(heldOutOf(scorer)).toBe(0.1);
		expect(heldOutOf({ args: ['{file}', '{eval}'] })).toBe(1);
	});

	it('starts on the newest score, else on the file a template trains on by default', () => {
		expect(scaleOf([score({ eval_key: 'b.txt', held_out: 1 }), score({})], scale)).toEqual({ evalKey: 'b.txt', heldOut: 1 });
		expect(scaleOf([score({ eval_key: null })], scale)).toEqual(scale);
		expect(evalDefaultOf([{ arguments: [{ flag: '--steps', title: '', description: '', type: 'integer', default: '5', min: null, max: null }, { flag: '--input-data-path', title: '', description: '', type: 'input', default: '/input/shakespeare.txt', min: null, max: null }] }])).toBe('shakespeare.txt');
		expect(evalDefaultOf([])).toBeNull();
	});

	it('reads a model newest score on the same file and share only, and says when one runs or failed', () => {
		const scores = [score({ order: 'running', phase: 'running', measures: {} }), score({ order: 'failed', outcome: 'failed', measures: {} }), score({ order: 'other-share', held_out: 1, measures: { bits_per_byte: 1 } }), score({ order: 'scored', measures: { bits_per_byte: 2.5 } }), score({ order: 'older', measures: { bits_per_byte: 3 } })];
		expect(scoreOn(scores, model, scale, 'bits_per_byte')).toEqual({ value: 2.5, at: '2026-12-06T10:00:00Z', running: 'running', failed: 'failed' });
		expect(scoreOn(scores, upload, scale, 'bits_per_byte')).toEqual({ value: null, at: null, running: null, failed: null });
		expect(scoreOn([score({ model_order: null, model_path: null, model_key: 'models/mine.pt' })], upload, scale, 'bits_per_byte').value).toBe(2);
	});

	it('sorts the best score first, the unscored last in their order', () => {
		const values: Record<string, number | null> = { a: null, b: 3, c: 1, d: null, e: 2 };
		const rank = (better: 'higher' | 'lower') => (k: string) => (values[k] == null ? null : { group: 0, value: values[k]!, better });
		expect(byScore(['a', 'b', 'c', 'd', 'e'], rank('lower'))).toEqual(['c', 'e', 'b', 'a', 'd']);
		expect(byScore(['a', 'b', 'c', 'd', 'e'], rank('higher'))).toEqual(['b', 'e', 'c', 'a', 'd']);
	});

	it('ranks models whose scorers share their first measure on one scale, a couch checkpoint beside an adapter', () => {
		const adapters: ModelScorer = { ...scorer, name: 'adapter-score', loads: 'adapter.json' };
		expect(rankOf([scorer, adapters], 'run/adapter.json', 1.4)).toEqual({ group: 0, value: 1.4, better: 'lower' });
		expect(rankOf([scorer, adapters], 'run/checkpoint.pt', 2.1)).toEqual({ group: 0, value: 2.1, better: 'lower' });
		const ranks: Record<string, ReturnType<typeof rankOf>> = { gpt: rankOf([scorer, adapters], 'a/checkpoint.pt', 2.1), lora: rankOf([scorer, adapters], 'b/adapter.json', 1.4), gpt2: rankOf([scorer, adapters], 'c/checkpoint.pt', 1.9) };
		expect(byScore(['gpt', 'lora', 'gpt2'], (k) => ranks[k] ?? null)).toEqual(['lora', 'gpt2', 'gpt']);
		expect(sharedMeasure([scorer, adapters])?.name).toBe('bits_per_byte');
		expect(sharedMeasure([scorer])?.name).toBe('bits_per_byte');
		expect(sharedMeasure([])).toBeNull();
	});

	it("reads and sorts each model by its own scorer's first measure, never one scorer's against another's", () => {
		const accuracy: ModelScorer = { ...scorer, name: 'adapter-score', loads: 'adapter.json', measures: [{ name: 'accuracy', title: 'Accuracy', description: 'd', better: 'higher' }] };
		expect(measureOf([scorer, accuracy], 'run/adapter.json')?.name).toBe('accuracy');
		expect(measureOf([scorer, accuracy], 'run/checkpoint.pt')?.name).toBe('bits_per_byte');
		const ranks: Record<string, { group: number; value: number; better: 'higher' | 'lower' }> = {
			gpt2: { group: 0, value: 2, better: 'lower' },
			gpt3: { group: 0, value: 3, better: 'lower' },
			lora9: { group: 1, value: 0.9, better: 'higher' },
			lora5: { group: 1, value: 0.5, better: 'higher' }
		};
		expect(byScore(['lora5', 'gpt3', 'lora9', 'gpt2'], (k) => ranks[k] ?? null)).toEqual(['gpt2', 'gpt3', 'lora9', 'lora5']);
		expect(rankOf([scorer, accuracy], 'run/adapter.json', 0.9)).toEqual({ group: 1, value: 0.9, better: 'higher' });
		expect(rankOf([scorer, accuracy], 'run/checkpoint.pt', 2)).toEqual({ group: 0, value: 2, better: 'lower' });
		expect(rankOf([scorer, accuracy], 'run/checkpoint.pt', null)).toBeNull();
		expect(rankOf([scorer], 'run/adapter.json', 1)).toBeNull();
		expect(sharedMeasure([scorer, accuracy])).toBeNull();
		expect(sharedMeasure([scorer, { ...accuracy, measures: [{ name: 'bits_per_byte', title: 'Bits per byte', description: 'd', better: 'higher' }] }])).toBeNull();
	});

	it('holds Score from a placed score until it is listed or ends, and for good when its order said no id', () => {
		expect(holdsScore('s', false, false, false)).toBe(true);
		expect(holdsScore('s', true, false, false)).toBe(false);
		expect(holdsScore('s', false, true, false)).toBe(false);
		expect(holdsScore(null, false, false, false)).toBe(false);
		expect(holdsScore(null, false, false, true)).toBe(true);
	});
});

describe('what the Models tab sends and shows', () => {
	const ORDER_ID = '3f2a0c1e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';

	it('takes an endpoint only over https, on the gateway when its domain is set, and plain http only on this machine', () => {
		expect(endpointFault(`https://${ORDER_ID}.run.example.io`, ORDER_ID, 'run.example.io')).toBeNull();
		expect(endpointFault(`http://${ORDER_ID}.run.example.io`, ORDER_ID)).toBe('its endpoint is not https');
		expect(endpointFault(`http://${ORDER_ID}.localhost:5194`, ORDER_ID)).toBeNull();
		expect(endpointFault(`https://${ORDER_ID}.run.example.io`, ORDER_ID, 'run.example.io')).toBeNull();
		expect(endpointFault(`https://${ORDER_ID}.RUN.example.io`, ORDER_ID, 'Run.Example.io')).toBeNull();
		expect(endpointFault(`https://${ORDER_ID}.elsewhere.example`, ORDER_ID, 'run.example.io')).toBe('its endpoint is not on the gateway');
		expect(endpointFault(`https://${ORDER_ID}.run.example.io.evil.example`, ORDER_ID, 'run.example.io')).toBe('its endpoint is not on the gateway');
	});

	it('trusts only a local endpoint while no gateway domain is set', () => {
		expect(endpointFault(`https://${ORDER_ID}.run.example.io`, ORDER_ID)).toContain('WINDLET_GATEWAY_DOMAIN');
		expect(endpointFault(`https://${ORDER_ID}.anywhere.example`, ORDER_ID, '')).toContain('WINDLET_GATEWAY_DOMAIN');
		expect(endpointFault(`http://${ORDER_ID}.localhost:5194`, ORDER_ID)).toBeNull();
		expect(endpointFault(`https://${ORDER_ID}.run.windlet.test`, ORDER_ID)).toBeNull();
	});

	it('cuts a reply to what a message may hold, never through a character', () => {
		expect(cutText('short', 10)).toBe('short');
		expect(cutText('abcdef', 3)).toBe('abc');
		const cut = cutText('ab\u{1F600}cd', 3);
		expect(cut).toBe('ab');
		expect(cut.isWellFormed()).toBe(true);
		const lone = cutText('a\ud83db', 10);
		expect(lone.isWellFormed()).toBe(true);
		expect(typeof chatOf({ order: ORDER_ID, messages: [{ role: 'user', content: 'q' }, { role: 'assistant', content: lone }, { role: 'user', content: 'q' }], max_tokens: 100, temperature: 0.8, top_k: 40 })).toBe('object');
	});

	it('sends the end of a long conversation, starting on a message of the person, so the server never refuses it', () => {
		const turn = (i: number): ChatMessage => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: `m${i}` });
		const short = [turn(0), turn(1), turn(2)];
		expect(historyToSend(short)).toEqual(short);
		const long = Array.from({ length: 61 }, (_, i) => turn(i));
		const sent = historyToSend(long);
		expect(sent.length).toBeLessThanOrEqual(CHAT_MESSAGES_MAX);
		expect(sent[0]?.role).toBe('user');
		expect(sent.at(-1)).toEqual(turn(60));
		expect(typeof chatOf({ order: ORDER_ID, messages: sent, max_tokens: 100, temperature: 0.8, top_k: 40 })).toBe('object');
		expect(historyToSend([turn(1)])).toEqual([]);
	});

	it('keeps a conversation of long messages in letters of three bytes under what the server takes in bytes', () => {
		const wide = (i: number): ChatMessage => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: '漢'.repeat(8000) });
		const long = Array.from({ length: 49 }, (_, i) => wide(i));
		expect(sentBytes(long)).toBeGreaterThan(CHAT_SENT_BYTES_MAX);
		expect(typeof chatOf({ order: ORDER_ID, messages: long, max_tokens: 100, temperature: 0.8, top_k: 40 })).toBe('string');
		const sent = historyToSend(long);
		expect(sentBytes(sent)).toBeLessThanOrEqual(CHAT_SENT_BYTES_MAX);
		expect(sent.length).toBeGreaterThan(1);
		expect(sent[0]?.role).toBe('user');
		expect(sent.at(-1)).toEqual(long.at(-1));
		expect(typeof chatOf({ order: ORDER_ID, messages: sent, max_tokens: 100, temperature: 0.8, top_k: 40 })).toBe('object');
		const escaped = Array.from({ length: 49 }, (_, i): ChatMessage => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: ''.repeat(8000) }));
		expect(sentBytes(historyToSend(escaped))).toBeLessThanOrEqual(CHAT_SENT_BYTES_MAX);
	});

	it('says a placed order ended unseen only when the person did not stop it, by the id its card showed', () => {
		expect(placedEnded('3f2a0c')).toContain('order 3f2a0c');
		expect(endedUnasked(true, false, false)).toBe(true);
		expect(endedUnasked(true, false, true)).toBe(false);
		expect(endedUnasked(true, true, false)).toBe(false);
		expect(endedUnasked(false, false, false)).toBe(false);
	});

	it('sees a placed order ended by its end fact or by a read that lists it ended, so a gap in the stream cannot hold the tab', () => {
		expect(placedOver(null, true, [ORDER_ID])).toBe(false);
		expect(placedOver(ORDER_ID, true, [])).toBe(true);
		expect(placedOver(ORDER_ID, false, [ORDER_ID])).toBe(true);
		expect(placedOver(ORDER_ID, false, ['other'])).toBe(false);
		expect(placing(ORDER_ID, null, placedOver(ORDER_ID, false, [ORDER_ID]))).toBe(false);
		const ended = { order: ORDER_ID, phase: 'ended', port: 8080 } as never;
		expect(endedLoadsOf([ended, { order: 'b', phase: 'ended', port: null } as never, { order: 'c', phase: 'running', port: 8080 } as never])).toEqual([ORDER_ID]);
	});

	it('holds Load for an order placed without an id until a model shows loaded, and for a named one until it shows or ends', () => {
		expect(holdsLoad(null, null, false, true)).toBe(true);
		expect(holdsLoad(null, ORDER_ID, false, true)).toBe(false);
		expect(holdsLoad(null, null, false, false)).toBe(false);
		expect(holdsLoad(ORDER_ID, null, false, false)).toBe(true);
		expect(holdsLoad(ORDER_ID, null, placedOver(ORDER_ID, false, [ORDER_ID]), false)).toBe(false);
	});

	it('holds the buttons from the order placed until it shows as loaded or ends', () => {
		expect(placing(null, null, false)).toBe(false);
		expect(placing(ORDER_ID, null, false)).toBe(true);
		expect(placing(ORDER_ID, ORDER_ID, false)).toBe(false);
		expect(placing(ORDER_ID, null, true)).toBe(false);
	});
});
