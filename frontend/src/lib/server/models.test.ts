import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Models } from '#lib/apiTypes.js';
import { MOCK_ACCOUNT_ID } from '#lib/mockFixtures.js';
import { sendAccountCommand } from './accountCommands';
import { forgetMockState, MOCK_TRAINED_ORDER } from './mockData';
import type { OwnModels } from '#lib/ownModels.js';
import { chatWithModel, forgetTokens, readModels, readOwnModels, textWithin } from './models';
import { gatewayDomainOf } from './utils';
import { forgetSurfaces } from './surface';
import { answer, asFetch, servingApi } from './testApi';

const env = vi.hoisted(() => ({ MOCK_MODE: '', WINDLET_API_URL: '', WINDLET_GATEWAY_DOMAIN: '' }));

vi.mock('$app/env/private', () => ({
	get MOCK_MODE() {
		return env.MOCK_MODE;
	},
	get WINDLET_API_URL() {
		return env.WINDLET_API_URL;
	},
	get WINDLET_GATEWAY_DOMAIN() {
		return env.WINDLET_GATEWAY_DOMAIN;
	},
	SITE_URL: '',
	BEST_ENDPOINT: '',
	HANKO_API_URL: ''
}));

const ME = '00000000-0000-4000-8000-000000000001';
const API = 'http://localhost:5180';
const QUERIES = `${API}/api/best/tenants/${ME}/queries`;
const COMMANDS = `${API}/api/best/tenants/${ME}/commands`;
const ORDER = '3f2a0c1e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const TRAINED = '9c1b2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const ENDPOINT = `https://${ORDER}.run.windlet.test`;
const SERVER = { name: 'couch-gpt', title: 'couch GPT', description: 'd', image: `ghcr.io/x/couch-serve@sha256:${'a'.repeat(64)}`, loads: 'checkpoint.pt', args: ['--checkpoint', '{file}'], port: 8080, deadline_seconds: 1800, disk_bytes: 2147483648, contract: '1.0' };
const NAMED = (names: string) => `${QUERIES}/get-storage?limit=1000&files_named=${encodeURIComponent(names)}`;
const stored = (order: string, files: { path: string; bytes: number }[], files_truncated = false) => ({ order, bytes: 1, files, files_truncated });
const CHAT = { order: ORDER, messages: [{ role: 'user', content: 'To be' }], max_tokens: 100, temperature: 0.8, top_k: 40 };

function event(fetchFn: typeof fetch, path: string, body?: unknown, accountId = ME): RequestEvent {
	const url = new URL(`https://windlet.example/accounts/${accountId}/playground${path}`);
	return {
		params: { accountId },
		locals: { isAuthenticated: true, accountId, userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request(url, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
	} as unknown as RequestEvent;
}

function running(over: Record<string, unknown> = {}) {
	return { order: { order: ORDER, phase: 'running', port: 8080, endpoint: ENDPOINT, ...over } };
}

function token(n = 1) {
	return answer(201, { id: 'x', correlationId: 'x', answer: { token: `wot_t${n}.s`, expires_at: new Date(Date.now() + 300_000).toISOString() } });
}

afterEach(() => {
	forgetSurfaces();
	forgetTokens();
	forgetMockState();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	env.WINDLET_GATEWAY_DOMAIN = '';
	vi.restoreAllMocks();
});

describe("a team's own models (Windlet.Ui#272)", () => {
	it('reads the outputs that hold a PEFT adapter, the team own scores of get-model-scores, and the runs of each model, six at a time', async () => {
		env.WINDLET_API_URL = API;
		const readers = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'];
		const fetchFn = servingApi(API, ME, {
			[NAMED('adapter_config.json')]: () => answer(200, { objects: [], outputs: [{ ...stored(TRAINED, [{ path: 'peft/adapter_config.json', bytes: 1 }]), image: 'r/t/own:1', args: ['--epochs', '1'], read_by: readers }] }),
			[`${QUERIES}/get-model-scores?limit=200`]: () => answer(200, { scores: [{ order: 'r1', scorer: null, model_order: TRAINED, model_path: null, model_key: null, eval_key: 'data/eval/', held_out: null, phase: 'ended', outcome: 'finished', queued_at: '', ended_at: null, measures: { val_loss: 1.1 } }] }),
			[`${QUERIES}/get-training-runs?orders=${TRAINED}`]: () => answer(200, { runs: [{ order: TRAINED, points: [{ step: 0, values: {} }, { step: 9, values: {} }], best: { step: 9, value: 0.85 } }] })
		});
		const own = (await (await readOwnModels(event(asFetch(fetchFn), '/own-models'))).json()) as OwnModels;
		expect(own.models.map((m) => [m.order, m.best?.value, m.readers[0]])).toEqual([[TRAINED, 0.85, { order: 'r1', data: 'data/eval/', measured: true, best: 1.1 }]]);
		expect(own.evals).toEqual(['data/eval/']);
		expect(own.incomplete).toBe(false);
		const full = servingApi(API, ME, {
			[NAMED('adapter_config.json')]: () => answer(200, { objects: [], outputs: [] }),
			[`${QUERIES}/get-model-scores?limit=200`]: () => answer(200, { scores: Array.from({ length: 200 }, (_, i) => ({ order: `s-${i}`, scorer: null, measures: {} })) })
		});
		expect(((await (await readOwnModels(event(asFetch(full), '/own-models'))).json()) as OwnModels).incomplete, 'a full page of scores may hide more').toBe(true);
	});
});

describe('the models a person can load', () => {
	it('lists the finished outputs and uploads a server loads, and the order with a port that runs as loaded', async () => {
		env.WINDLET_API_URL = API;
		const ended = { order: TRAINED, phase: 'ended', outcome: 'finished', output_state: 'stored', ended_at: '2026-11-13T14:10:00Z' };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [], servers: [SERVER] }),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [running().order, ended, { ...ended, order: 'x', outcome: 'failed' }, { order: 'served-before', phase: 'ended', outcome: 'stopped', port: 8080 }] }),
			[NAMED('checkpoint.pt')]: () => answer(200, { objects: [{ key: 'playground/checkpoint.pt', bytes: 9, stored_at: '2026-11-12T10:00:00Z' }], outputs: [stored(TRAINED, [{ path: 'checkpoint.pt', bytes: 40 }])] }),
			[`${QUERIES}/get-menu`]: () => answer(200, { own_models: [] })
		});
		const models = (await (await readModels(event(asFetch(fetchFn), '/models'))).json()) as Models;
		expect(models.servers).toEqual([SERVER]);
		expect(models.models.map((m) => [m.source, m.key, m.path])).toEqual([
			['order', `orders/${TRAINED}/`, 'checkpoint.pt'],
			['upload', 'playground/checkpoint.pt', 'playground/checkpoint.pt']
		]);
		expect(models.loaded?.order).toBe(ORDER);
		expect(models.endedLoads).toEqual(['served-before']);
		expect(fetchFn.mock.calls.some(([url]) => String(url).includes('get-job-output'))).toBe(false);
	});

	it('reads the scorers that score a file a server loads, the scores, and the file a template trains on by default (Windlet.Ui#253)', async () => {
		env.WINDLET_API_URL = API;
		const scorer = { name: 'couch-score', title: 'Score', description: 'd', image: `ghcr.io/x/score@sha256:${'b'.repeat(64)}`, loads: 'checkpoint.pt', args: ['--model', '{file}', '--eval-data-path', '{eval}', '--held-out', '0.1'], deadline_seconds: 1800, disk_bytes: 1, measures: [{ name: 'bits_per_byte', title: 'Bits per byte', description: 'd', better: 'lower' }], contract: '1.0' };
		const noEval = { ...scorer, name: 'no-eval', args: ['--model', '{file}'] };
		const score = { order: ORDER, scorer: 'couch-score', model_order: TRAINED, model_path: 'checkpoint.pt', model_key: null, eval_key: 'shakespeare.txt', held_out: 0.1, phase: 'ended', outcome: 'finished', queued_at: '2026-12-06T10:00:00Z', ended_at: '2026-12-06T10:02:00Z', measures: { bits_per_byte: 2.25 } };
		const couch = { name: 'couch', title: 'c', description: 'd', image: 'i', args: [], deadline_seconds: 1, arguments: [{ flag: '--steps', type: 'integer', default: '5' }, { flag: '--input-data-path', type: 'input', default: '/input/shakespeare.txt' }] };
		const routes = (scores: () => Response) =>
			servingApi(API, ME, {
				[`${QUERIES}/get-templates`]: () => answer(200, { templates: [couch], servers: [SERVER], scorers: [scorer, noEval] }),
				[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [] }),
				[NAMED('checkpoint.pt')]: () => answer(200, { objects: [], next: null, outputs: [] }),
				[`${QUERIES}/get-model-scores?limit=200`]: scores,
				[`${QUERIES}/get-menu`]: () => answer(200, {})
			});
		const models = (await (await readModels(event(asFetch(routes(() => answer(200, { scores: [score, { ...score, order: 'own', scorer: null, model_path: null, eval_key: 'data/eval/', held_out: null, measures: { val_loss: 1.1 } }] }))), '/models'))).json()) as Models;
		expect(models.scorers.map((s) => s.name)).toEqual(['couch-score']);
		expect(models.scores).toEqual([score]);
		expect(models.scoresUnavailable).toBe(false);
		expect(models.evalDefault).toBe('shakespeare.txt');
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const unread = (await (await readModels(event(asFetch(routes(() => answer(503, { error: 'down' }))), '/models'))).json()) as Models;
		expect(unread.scores).toEqual([]);
		expect(unread.scoresUnavailable).toBe(true);
		expect(unread.scorers).toHaveLength(1);
		const none = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [], servers: [SERVER] }),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [] }),
			[NAMED('checkpoint.pt')]: () => answer(200, { objects: [], next: null, outputs: [] }),
			[`${QUERIES}/get-menu`]: () => answer(200, {})
		});
		const unscored = (await (await readModels(event(asFetch(none), '/models'))).json()) as Models;
		expect(unscored.scoresUnavailable).toBe(false);
		expect(none.mock.calls.some(([url]) => String(url).includes('get-model-scores'))).toBe(false);
	});

	it('reads the models in a few queries however many finished runs the account has, never one per output (Windlet.Ui#220)', async () => {
		env.WINDLET_API_URL = API;
		const finished = Array.from({ length: 50 }, (_, i) => ({ order: `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`, phase: 'ended', outcome: 'finished', output_state: 'stored', ended_at: '2026-11-13T14:10:00Z' }));
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [], servers: [SERVER] }),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: finished }),
			[NAMED('checkpoint.pt')]: () => answer(200, { objects: [], next: null, outputs: finished.map((o) => stored(o.order, [{ path: 'checkpoint.pt', bytes: 40 }])) }),
			[`${QUERIES}/get-menu`]: () => answer(200, {})
		});
		const models = (await (await readModels(event(asFetch(fetchFn), '/models'))).json()) as Models;
		expect(models.models).toHaveLength(50);
		expect(models.incomplete).toBe(false);
		expect(fetchFn.mock.calls.filter(([url]) => String(url).startsWith(QUERIES))).toHaveLength(4);
	});

	it('offers every server whose contract this page speaks, whatever its name or the file it loads, and leaves out one of another or none', async () => {
		env.WINDLET_API_URL = API;
		const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const other = { ...SERVER, name: 'any-server', title: 'Any server', loads: 'weights.bin', args: ['serve', '--weights={file}'], port: 9000 };
		const later = { ...SERVER, name: 'later-server', loads: 'model.gguf', contract: '2.0' };
		const unversioned = { ...SERVER, name: 'unversioned', loads: 'old.pt', contract: null };
		const ended = { order: TRAINED, phase: 'ended', outcome: 'finished', output_state: 'stored', ended_at: '2026-11-13T14:10:00Z' };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [], servers: [SERVER, other, later, unversioned] }),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [ended] }),
			[NAMED('checkpoint.pt,weights.bin')]: () => answer(200, { objects: [], outputs: [stored(TRAINED, [{ path: 'weights.bin', bytes: 40 }])] }),
			[`${QUERIES}/get-menu`]: () => answer(200, { own_models: [] })
		});
		const models = (await (await readModels(event(asFetch(fetchFn), '/models'))).json()) as Models;
		expect(models.servers.map((s) => s.name)).toEqual(['couch-gpt', 'any-server']);
		expect(models.models.map((m) => [m.path, m.server])).toEqual([['weights.bin', 'any-server']]);
		const said = error.mock.calls.map((c) => String(c[0])).join(' | ');
		expect(said).toContain('later-server');
		expect(said).toContain('unversioned');
	});

	it('says the list is incomplete when an output or the storage could not be read, and not when every read answered', async () => {
		env.WINDLET_API_URL = API;
		const ended = { order: TRAINED, phase: 'ended', outcome: 'finished', output_state: 'stored', ended_at: '2026-11-13T14:10:00Z' };
		const routes = (storage: () => Response) =>
			servingApi(API, ME, {
				[`${QUERIES}/get-templates`]: () => answer(200, { templates: [], servers: [SERVER] }),
				[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [ended] }),
				[NAMED('checkpoint.pt')]: storage,
				[`${QUERIES}/get-menu`]: () => answer(200, {})
			});
		const read = async (storage: () => Response) => (await (await readModels(event(asFetch(routes(storage)), '/models'))).json()) as Models;
		const listing = [stored(TRAINED, [{ path: 'checkpoint.pt', bytes: 40 }])];
		expect((await read(() => answer(200, { objects: [], next: null, outputs: listing }))).incomplete).toBe(false);
		const cutListing = await read(() => answer(200, { objects: [], next: null, outputs: [stored(TRAINED, [], true)] }));
		expect(cutListing.incomplete).toBe(true);
		expect(cutListing.models).toEqual([]);
		const unlisted = await read(() => answer(200, { objects: [], next: null, outputs: [] }));
		expect(unlisted.incomplete).toBe(true);
		expect(unlisted.models).toEqual([]);
		expect((await read(() => answer(200, { objects: [], next: null, outputs: [{ order: TRAINED, bytes: 1, files: null, files_truncated: null }] }))).incomplete).toBe(true);
		expect((await read(() => answer(503, {}))).incomplete).toBe(true);
		expect((await read(() => answer(200, { objects: [], next: 'k', outputs: listing }))).incomplete).toBe(true);
	});

	it('says the list is incomplete when the orders read or the finished outputs are more than it reads, and never when no server is listed', async () => {
		env.WINDLET_API_URL = API;
		const finished = (n: number) => ({ order: `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`, phase: 'ended', outcome: 'finished', output_state: 'stored', ended_at: '2026-11-13T14:10:00Z' });
		const read = async (orders: unknown[], servers: unknown[] = [SERVER], storage?: () => Response) => {
			const outputs = orders.map((o) => stored((o as { order: string }).order, []));
			const f = servingApi(API, ME, {
				[`${QUERIES}/get-templates`]: () => answer(200, { templates: [], servers }),
				[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders }),
				[servers.length > 0 ? NAMED('checkpoint.pt') : `${QUERIES}/get-storage?limit=1000`]: storage ?? (() => answer(200, { objects: [], next: null, outputs })),
				[`${QUERIES}/get-menu`]: () => answer(200, {})
			});
			return ((await (await readModels(event(asFetch(f), '/models'))).json()) as Models).incomplete;
		};
		const running = { order: ORDER, phase: 'running', port: null };
		expect(await read(Array.from({ length: 50 }, (_, i) => finished(i)))).toBe(false);
		expect(await read(Array.from({ length: 51 }, (_, i) => finished(i)))).toBe(true);
		expect(await read(Array.from({ length: 199 }, () => running))).toBe(false);
		expect(await read(Array.from({ length: 200 }, () => running))).toBe(true);
		expect(await read([finished(1)], [], () => answer(503, {}))).toBe(false);
	});

	it('expects no output listed when no spoken server loads a file by a name get-storage takes, so the list is not called incomplete', async () => {
		env.WINDLET_API_URL = API;
		const ended = { order: TRAINED, phase: 'ended', outcome: 'finished', output_state: 'stored', ended_at: '2026-11-13T14:10:00Z' };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [], servers: [{ ...SERVER, loads: 'a/b.pt' }] }),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [ended] }),
			[`${QUERIES}/get-storage?limit=1000`]: () => answer(200, { objects: [], next: null, outputs: [{ order: TRAINED, bytes: 1, files: null, files_truncated: null }] }),
			[`${QUERIES}/get-menu`]: () => answer(200, {})
		});
		const models = (await (await readModels(event(asFetch(fetchFn), '/models'))).json()) as Models;
		expect(models.models).toEqual([]);
		expect(models.incomplete).toBe(false);
	});

	it('asks for no output files when no server is listed', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [] }),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [{ order: TRAINED, phase: 'ended', outcome: 'finished', output_state: 'stored' }] }),
			[`${QUERIES}/get-menu`]: () => answer(200, {})
		});
		const models = (await (await readModels(event(asFetch(fetchFn), '/models'))).json()) as Models;
		expect(models.models).toEqual([]);
		expect(fetchFn.mock.calls.some(([url]) => String(url).includes('get-job-output') || String(url).includes('files_named'))).toBe(false);
	});

	it('loads a model with run-job on a port, its disk and an order output as input, and unloads it with stop-job', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c', correlationId: 'c' }) });
		const load = { action: 'run-job', model: 'NVIDIA GeForce RTX 5090', image: SERVER.image, args: ['--checkpoint', `/input/orders/${TRAINED}/checkpoint.pt`], inputs: [`orders/${TRAINED}/`], deadlineSeconds: 1800, port: 8080, diskBytes: 2147483648 };
		expect((await sendAccountCommand(event(asFetch(fetchFn), '', load))).status).toBe(201);
		expect((await sendAccountCommand(event(asFetch(fetchFn), '', { action: 'stop-job', order: ORDER }))).status).toBe(201);
		const sent = fetchFn.mock.calls.filter(([url]) => url === COMMANDS).map(([, init]) => JSON.parse((init as RequestInit).body as string) as { type: string; data: Record<string, unknown> });
		expect(sent[0]).toMatchObject({ type: 'RunJob', data: { Inputs: [`orders/${TRAINED}/`], Port: 8080, DiskBytes: 2147483648, DeadlineSeconds: 1800 } });
		expect(sent[1]).toMatchObject({ type: 'StopJob', data: { CorrelationId: ORDER, TenantId: ME } });
	});

	it.each([
		[{ port: 80 }],
		[{ port: 70000 }],
		[{ diskBytes: 0 }],
		[{ diskBytes: 1.5 }],
		[{ inputs: [`orders/${TRAINED}`] }]
	])('refuses a load that is not one (%j), and sends nothing', async (over) => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {});
		const load = { action: 'run-job', model: 'm', image: 'busybox', args: [], inputs: [`orders/${TRAINED}/`], deadlineSeconds: 60, port: 8080, diskBytes: 1, ...over };
		expect((await sendAccountCommand(event(asFetch(fetchFn), '', load))).status).toBe(400);
		expect(fetchFn.mock.calls.some(([url]) => url === COMMANDS)).toBe(false);
	});

	it('refuses to stop what is not an order id', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {});
		expect((await sendAccountCommand(event(asFetch(fetchFn), '', { action: 'stop-job', order: 'o-1' }))).status).toBe(400);
	});
});

describe('a message to a loaded model', () => {
	function api(model: () => Response, order = () => answer(200, running())) {
		return servingApi(API, ME, {
			[`${QUERIES}/get-order?order=${ORDER}`]: order,
			[COMMANDS]: () => token(),
			[`${ENDPOINT}/v1/chat/completions`]: model
		});
	}

	it('asks a token for the order, calls its endpoint with it and answers only the reply', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = api(() => answer(200, { choices: [{ message: { role: 'assistant', content: ' or not to be' } }] }));
		const res = await chatWithModel(event(asFetch(fetchFn), '/chat', { ...CHAT, extra: 'dropped' }));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ content: ' or not to be' });
		const command = fetchFn.mock.calls.find(([url]) => url === COMMANDS);
		expect(JSON.parse((command?.[1] as RequestInit).body as string)).toMatchObject({ type: 'IssueOrderToken', data: { TenantId: ME, Order: ORDER } });
		const call = fetchFn.mock.calls.find(([url]) => url === `${ENDPOINT}/v1/chat/completions`);
		const init = call?.[1] as RequestInit;
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer wot_t1.s');
		expect(JSON.parse(init.body as string)).toEqual({ messages: CHAT.messages, max_tokens: 100, temperature: 0.8, top_k: 40 });
		expect(init.redirect).toBe('error');
		expect(init.credentials).toBe('omit');
		expect(new Headers(init.headers).has('cookie')).toBe(false);
	});

	it('never shows the token to the browser nor writes it to a log', async () => {
		env.WINDLET_API_URL = API;
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const said: string[] = [];
		for (const model of [() => answer(200, { choices: [{ message: { content: 'x' } }] }), () => answer(500, { error: 'wot_t1.s' }), () => answer(401, {}), () => answer(200, { not: 'one' })]) {
			forgetTokens();
			said.push(await (await chatWithModel(event(asFetch(api(model)), '/chat', CHAT))).text());
		}
		expect(said.join(' ')).not.toContain('wot_');
		expect(JSON.stringify(logged.mock.calls)).not.toContain('wot_');
	});

	it('calls only the gateway when its domain is set', async () => {
		env.WINDLET_API_URL = API;
		env.WINDLET_GATEWAY_DOMAIN = 'run.windlet.test';
		const on = api(() => answer(200, { choices: [{ message: { content: 'x' } }] }));
		expect((await chatWithModel(event(asFetch(on), '/chat', CHAT))).status).toBe(200);
		env.WINDLET_GATEWAY_DOMAIN = 'run.elsewhere.test';
		const off = api(() => answer(200, { choices: [{ message: { content: 'x' } }] }));
		expect((await chatWithModel(event(asFetch(off), '/chat', CHAT))).status).toBe(502);
		expect(off.mock.calls.some(([url]) => url === COMMANDS || String(url).startsWith(ENDPOINT))).toBe(false);
	});

	it('cuts a long reply to what a message holds, and refuses one larger than a reply', async () => {
		env.WINDLET_API_URL = API;
		const long = api(() => answer(200, { choices: [{ message: { content: 'a'.repeat(20_000) } }] }));
		const res = await chatWithModel(event(asFetch(long), '/chat', CHAT));
		expect(((await res.json()) as { content: string }).content).toHaveLength(8000);
		forgetTokens();
		const endless = api(() => new Response('x'.repeat(1024 * 1024 + 1), { status: 200 }));
		expect((await chatWithModel(event(asFetch(endless), '/chat', CHAT))).status).toBe(502);
	});

	it('stops asking the model when the person leaves, and says the traffic is spent on a 429', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = api(() => answer(200, { choices: [{ message: { content: 'x' } }] }));
		const left = new AbortController();
		const asked = event(asFetch(fetchFn), '/chat', CHAT);
		Object.defineProperty(asked, 'request', { value: new Request(asked.url, { method: 'POST', body: JSON.stringify(CHAT), signal: left.signal }) });
		await chatWithModel(asked);
		const init = fetchFn.mock.calls.find(([url]) => url === `${ENDPOINT}/v1/chat/completions`)?.[1] as RequestInit;
		expect(init.signal?.aborted).toBe(false);
		left.abort();
		expect(init.signal?.aborted).toBe(true);
		forgetTokens();
		expect((await chatWithModel(event(asFetch(api(() => answer(429, {}))), '/chat', CHAT))).status).toBe(429);
	});

	it('keeps the token for the next message, and when the gateway refuses a kept one asks a new one and sends the message again', async () => {
		env.WINDLET_API_URL = API;
		let issued = 0;
		let refuseOnce = false;
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-order?order=${ORDER}`]: () => answer(200, running()),
			[COMMANDS]: () => token(++issued),
			[`${ENDPOINT}/v1/chat/completions`]: () => {
				if (!refuseOnce) return answer(200, { choices: [{ message: { content: 'x' } }] });
				refuseOnce = false;
				return answer(401, {});
			}
		});
		const tokens = () => fetchFn.mock.calls.filter(([url]) => url === COMMANDS).length;
		const sent = () => fetchFn.mock.calls.filter(([url]) => url === `${ENDPOINT}/v1/chat/completions`).map(([, init]) => new Headers((init as RequestInit).headers).get('Authorization'));
		await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT));
		await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT));
		expect(tokens()).toBe(1);
		refuseOnce = true;
		const res = await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT));
		expect(res.status).toBe(200);
		expect(tokens()).toBe(2);
		expect(sent().slice(-2)).toEqual(['Bearer wot_t1.s', 'Bearer wot_t2.s']);
	});

	it('keeps a token only for the first half of its life, so a message sent with it never outlasts it', async () => {
		env.WINDLET_API_URL = API;
		const t0 = Date.parse('2026-11-16T12:00:00Z');
		let now = t0;
		vi.spyOn(Date, 'now').mockImplementation(() => now);
		let issued = 0;
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-order?order=${ORDER}`]: () => answer(200, running()),
			[COMMANDS]: () => answer(201, { id: 'x', correlationId: 'x', answer: { token: `wot_t${++issued}.s`, expires_at: new Date(now + 60_000).toISOString() } }),
			[`${ENDPOINT}/v1/chat/completions`]: () => answer(200, { choices: [{ message: { content: 'x' } }] })
		});
		await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT));
		now = t0 + 29_000;
		await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT));
		expect(issued).toBe(1);
		now = t0 + 31_000;
		await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT));
		expect(issued).toBe(2);
	});

	it('waits for the model no longer than its token lasts', async () => {
		env.WINDLET_API_URL = API;
		const lasting = (ms: number) =>
			servingApi(API, ME, {
				[`${QUERIES}/get-order?order=${ORDER}`]: () => answer(200, running()),
				[COMMANDS]: () => answer(201, { id: 'x', correlationId: 'x', answer: { token: 'wot_t1.s', expires_at: new Date(Date.now() + ms).toISOString() } }),
				[`${ENDPOINT}/v1/chat/completions`]: () => answer(200, { choices: [{ message: { content: 'x' } }] })
			});
		const signalOf = (f: ReturnType<typeof servingApi>) => (f.mock.calls.find(([url]) => url === `${ENDPOINT}/v1/chat/completions`)?.[1] as RequestInit).signal;
		const brief = lasting(1_500);
		await chatWithModel(event(asFetch(brief), '/chat', CHAT));
		forgetTokens();
		const long = lasting(300_000);
		await chatWithModel(event(asFetch(long), '/chat', CHAT));
		await new Promise((r) => setTimeout(r, 1_600));
		expect(signalOf(brief)?.aborted).toBe(true);
		expect(signalOf(long)?.aborted).toBe(false);
	});

	it('says not loaded once a new token is refused too, and never asks a third', async () => {
		env.WINDLET_API_URL = API;
		let refuse = false;
		const fetchFn = api(() => (refuse ? answer(401, {}) : answer(200, { choices: [{ message: { content: 'x' } }] })));
		const tokens = () => fetchFn.mock.calls.filter(([url]) => url === COMMANDS).length;
		const asked = () => fetchFn.mock.calls.filter(([url]) => url === `${ENDPOINT}/v1/chat/completions`).length;
		await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT));
		refuse = true;
		expect((await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT))).status).toBe(404);
		expect([tokens(), asked()]).toEqual([2, 3]);
		expect((await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT))).status).toBe(404);
		expect([tokens(), asked()]).toEqual([3, 4]);
		forgetTokens();
		const stillLoading = api(() => answer(404, {}));
		expect((await chatWithModel(event(asFetch(stillLoading), '/chat', CHAT))).status).toBe(409);
	});

	it('reads a reply whole across its pieces, a character split between two included, and stops past its bound', async () => {
		const bytes = new TextEncoder().encode('caf\u00e9 \u{1F600}');
		const pieces = (cuts: number[]) =>
			new Response(
				new ReadableStream<Uint8Array>({
					start(controller) {
						let from = 0;
						for (const to of [...cuts, bytes.length]) {
							controller.enqueue(bytes.slice(from, to));
							from = to;
						}
						controller.close();
					}
				})
			);
		expect(await textWithin(pieces([4, 7]), 100)).toBe('caf\u00e9 \u{1F600}');
		expect(await textWithin(pieces([4]), 5)).toBeNull();
		expect(await textWithin(new Response(null, { status: 204 }), 5)).toBe('');
	});

	it('trusts no endpoint while the gateway domain set is not a domain, and takes one that is', async () => {
		expect(gatewayDomainOf(undefined)).toBe('');
		expect(gatewayDomainOf(' Run.Example.io ')).toBe('run.example.io');
		expect(gatewayDomainOf('localhost')).toBe('localhost');
		for (const wrong of ['https://run.example.io', 'run.example.io:443', 'run.example.io.', '*.run.example.io', 'windlet']) expect(gatewayDomainOf(wrong), wrong).toBeNull();
		env.WINDLET_API_URL = API;
		env.WINDLET_GATEWAY_DOMAIN = 'https://run.windlet.test';
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const fetchFn = api(() => answer(200, { choices: [{ message: { content: 'x' } }] }));
		expect((await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT))).status).toBe(502);
		expect(fetchFn.mock.calls.some(([url]) => url === COMMANDS || String(url).startsWith(ENDPOINT))).toBe(false);
		expect(JSON.stringify(logged.mock.calls)).toContain('WINDLET_GATEWAY_DOMAIN');
	});

	it('says the model is loading while the order has no endpoint, and not loaded once it ended, without asking a token', async () => {
		env.WINDLET_API_URL = API;
		const loading = api(() => answer(500, {}), () => answer(200, running({ phase: 'pulling', endpoint: null })));
		expect((await chatWithModel(event(asFetch(loading), '/chat', CHAT))).status).toBe(409);
		const ended = api(() => answer(500, {}), () => answer(200, running({ phase: 'ended', endpoint: null })));
		expect((await chatWithModel(event(asFetch(ended), '/chat', CHAT))).status).toBe(404);
		expect([...loading.mock.calls, ...ended.mock.calls].some(([url]) => url === COMMANDS)).toBe(false);
	});

	it('never calls an endpoint the order does not name', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = api(() => answer(200, {}), () => answer(200, running({ endpoint: 'https://elsewhere.example' })));
		expect((await chatWithModel(event(asFetch(fetchFn), '/chat', CHAT))).status).toBe(502);
		expect(fetchFn.mock.calls.some(([url]) => String(url).startsWith('https://elsewhere'))).toBe(false);
	});

	it('passes a refusal of the model in its words and anything else as no answer', async () => {
		env.WINDLET_API_URL = API;
		const refused = api(() => answer(400, { error: { message: 'max_tokens must be from 1 to 2000' } }));
		const res = await chatWithModel(event(asFetch(refused), '/chat', CHAT));
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toContain('max_tokens must be from 1 to 2000');
		forgetTokens();
		const broken = api(() => answer(200, { not: 'a completion' }));
		expect((await chatWithModel(event(asFetch(broken), '/chat', CHAT))).status).toBe(502);
	});

	it('refuses a message that is not one before asking anything', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = api(() => answer(200, {}));
		expect((await chatWithModel(event(asFetch(fetchFn), '/chat', { ...CHAT, messages: [] }))).status).toBe(400);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('in mock mode loads, answers once ready and unloads', async () => {
		env.MOCK_MODE = 'true';
		const now = vi.spyOn(Date, 'now');
		now.mockReturnValue(1_800_000_000_000);
		const load = { action: 'run-job', model: 'm', image: 'busybox', args: [], inputs: [`orders/${MOCK_TRAINED_ORDER}/`], deadlineSeconds: 1800, port: 8080, diskBytes: 1 };
		const placed = (await (await sendAccountCommand(event(asFetch(vi.fn()), '', load, MOCK_ACCOUNT_ID))).json()) as { correlationId: string };
		const mockChat = { ...CHAT, order: placed.correlationId };
		expect((await chatWithModel(event(asFetch(vi.fn()), '/chat', mockChat, MOCK_ACCOUNT_ID))).status).toBe(409);
		now.mockReturnValue(1_800_000_010_000);
		const res = await chatWithModel(event(asFetch(vi.fn()), '/chat', mockChat, MOCK_ACCOUNT_ID));
		expect(res.status).toBe(200);
		expect(((await res.json()) as { content: string }).content.length).toBeLessThanOrEqual(100);
		const models = (await (await readModels(event(asFetch(vi.fn()), '/models', undefined, MOCK_ACCOUNT_ID))).json()) as Models;
		expect(models.loaded?.order).toBe(placed.correlationId);
		expect(models.models.some((m) => m.order === MOCK_TRAINED_ORDER)).toBe(true);
		expect((await sendAccountCommand(event(asFetch(vi.fn()), '', { action: 'stop-job', order: placed.correlationId }, MOCK_ACCOUNT_ID))).status).toBe(201);
		expect((await chatWithModel(event(asFetch(vi.fn()), '/chat', mockChat, MOCK_ACCOUNT_ID))).status).toBe(404);
	});
});
