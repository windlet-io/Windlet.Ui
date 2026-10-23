import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { proxyEventStream } from './stream';

const env = vi.hoisted(() => ({ MOCK_MODE: '', WINDLET_API_URL: '' }));

vi.mock('$app/env/private', () => ({
	get MOCK_MODE() {
		return env.MOCK_MODE;
	},
	get WINDLET_API_URL() {
		return env.WINDLET_API_URL;
	},
	SITE_URL: '',
	BEST_ENDPOINT: '',
	HANKO_API_URL: ''
}));

const ME = '00000000-0000-4000-8000-000000000001';

function eventFor(accountId: string, locals: Partial<App.Locals>, fetchFn: typeof fetch = vi.fn(), lastEventId?: string): RequestEvent {
	const headers = new Headers({ Accept: 'text/event-stream' });
	if (lastEventId) headers.set('Last-Event-ID', lastEventId);
	return {
		params: { accountId },
		locals: { isAuthenticated: false, accountId: '', userEmail: '', ...locals },
		url: new URL(`https://windlet.example/accounts/${accountId}/events`),
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request(`https://windlet.example/accounts/${accountId}/events`, { headers })
	} as unknown as RequestEvent;
}

afterEach(() => {
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('proxyEventStream', () => {
	it("refuses an anonymous visitor and another account's stream", async () => {
		expect((await proxyEventStream(eventFor(ME, {}))).status).toBe(401);
		expect((await proxyEventStream(eventFor('other', { isAuthenticated: true, accountId: ME }))).status).toBe(403);
	});

	it('relays the stream with the session and the resume point', async () => {
		env.WINDLET_API_URL = 'https://api.windlet.example';
		const body = new ReadableStream<Uint8Array>({
			start(c) {
				c.enqueue(new TextEncoder().encode('id: 7\ndata: {}\n\n'));
				c.close();
			}
		});
		const fetchFn = vi.fn(async () => new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
		const res = await proxyEventStream(eventFor(ME, { isAuthenticated: true, accountId: ME }, fetchFn as unknown as typeof fetch, '6'));
		expect(res.headers.get('Content-Type')).toBe('text/event-stream');
		expect(await res.text()).toContain('id: 7');
		const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(`https://api.windlet.example/events/stream`);
		const headers = new Headers(init.headers);
		expect(headers.get('Authorization')).toBe('Bearer jwt-1');
		expect(headers.get('Last-Event-ID')).toBe('6');
	});

	it("maps the API's 401 to a sign-in prompt, its 403 to not found and a failure to 502", async () => {
		env.WINDLET_API_URL = 'https://api.windlet.example';
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const owner = { isAuthenticated: true, accountId: ME };
		const answer = (status: number) => vi.fn(async () => new Response('', { status })) as unknown as typeof fetch;
		expect((await proxyEventStream(eventFor(ME, owner, answer(401)))).status).toBe(401);
		expect((await proxyEventStream(eventFor(ME, owner, answer(403)))).status).toBe(403);
		expect((await proxyEventStream(eventFor(ME, owner, answer(500)))).status).toBe(502);
		const down = vi.fn(async () => {
			throw new Error('socket hang up');
		}) as unknown as typeof fetch;
		expect((await proxyEventStream(eventFor(ME, owner, down))).status).toBe(502);
	});

	it("passes the message of the API's error envelope through", async () => {
		env.WINDLET_API_URL = 'https://api.windlet.example';
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const envelope = { error: { code: 'INVALID_PARAMETER', message: 'Last-Event-ID must be a number.' } };
		const refused = vi.fn(async () => new Response(JSON.stringify(envelope), { status: 400, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch;
		const res = await proxyEventStream(eventFor(ME, { isAuthenticated: true, accountId: ME }, refused, 'x'));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'Last-Event-ID must be a number.' });
	});
});
