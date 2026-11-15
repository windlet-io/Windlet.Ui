import { describe, expect, it } from 'vitest';
import type { ModelServer, Order } from './apiTypes';
import { argsOf, chatOf, endpointFault, fileOf, isOrderOutput, loadedOf, modelsOfOrder, modelsOfStorage, replyOf, withOutput } from './models';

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
	disk_bytes: 2 * 1024 ** 3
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
	it('finds a file a server loads in an order output, nested or not, and nothing else', () => {
		const files = [
			{ path: 'checkpoint.pt', bytes: 40 },
			{ path: 'losses.json', bytes: 2 },
			{ path: 'runs/best/checkpoint.pt', bytes: 41 }
		];
		expect(modelsOfOrder([server], order({}), files)).toEqual([
			{ source: 'order', order: ORDER, key: `orders/${ORDER}/`, path: 'checkpoint.pt', bytes: 40, at: '2026-11-13T14:10:00Z', server: 'couch-gpt' },
			{ source: 'order', order: ORDER, key: `orders/${ORDER}/`, path: 'runs/best/checkpoint.pt', bytes: 41, at: '2026-11-13T14:10:00Z', server: 'couch-gpt' }
		]);
		expect(modelsOfOrder([], order({}), files)).toEqual([]);
	});

	it('finds an uploaded file by its name', () => {
		const objects = [
			{ key: 'playground/checkpoint.pt', bytes: 9, stored_at: '2026-11-12T10:00:00Z' },
			{ key: 'playground/shakespeare.txt', bytes: 1, stored_at: '2026-11-12T10:00:00Z' }
		];
		expect(modelsOfStorage([server], objects)).toEqual([{ source: 'upload', order: null, key: 'playground/checkpoint.pt', path: 'playground/checkpoint.pt', bytes: 9, at: '2026-11-12T10:00:00Z', server: 'couch-gpt' }]);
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
		expect(endpointFault(`https://${ORDER}.run.windlet.io`, ORDER)).toBeNull();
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
