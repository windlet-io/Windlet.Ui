import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { forwardConsoleTurn } from './consoleTurn';
import { answer } from './testApi';

const env = vi.hoisted(() => ({ MOCK_MODE: '', WINDLET_API_URL: 'https://api.example' }));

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
const OTHER = '00000000-0000-4000-8000-000000000002';
const TURN_URL = `https://api.example/api/console/tenants/${ME}/turns`;

function eventFor(fetchFn: unknown, { accountId = ME, signedIn = true, body = '{"say":"hi"}' } = {}): RequestEvent {
	return {
		params: { accountId },
		locals: { isAuthenticated: signedIn, accountId: signedIn ? ME : '', userEmail: '' },
		url: new URL(`https://windlet.example/accounts/${accountId}/console`),
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request(`https://windlet.example/accounts/${accountId}/console`, { method: 'POST', body })
	} as unknown as RequestEvent;
}

afterEach(() => {
	env.MOCK_MODE = '';
	vi.restoreAllMocks();
});

describe('forwardConsoleTurn', () => {
	it("forwards the turn with the person's session and passes the stream through", async () => {
		const fetchFn = vi.fn(async () => new Response('event: done\ndata: {}\n\n', { status: 200 }));
		const res = await forwardConsoleTurn(eventFor(fetchFn));
		expect(res.headers.get('content-type')).toBe('text/event-stream');
		expect(await res.text()).toBe('event: done\ndata: {}\n\n');
		const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(TURN_URL);
		expect(init.body).toBe('{"say":"hi"}');
		expect(new Headers(init.headers).get('authorization')).toBe('Bearer jwt-1');
	});

	it('talks about the workspace the page is on, and leaves to the API who is in it', async () => {
		const fetchFn = vi.fn(async () => new Response('event: done\ndata: {}\n\n', { status: 200 }));
		await forwardConsoleTurn(eventFor(fetchFn, { accountId: OTHER }));
		const [url] = fetchFn.mock.calls[0] as unknown as [string];
		expect(url).toBe(`https://api.example/api/console/tenants/${OTHER}/turns`);
	});

	it('asks nothing of the API for nobody signed in, or mock mode', async () => {
		const fetchFn = vi.fn();
		expect((await forwardConsoleTurn(eventFor(fetchFn, { signedIn: false }))).status).toBe(401);
		env.MOCK_MODE = 'true';
		expect((await forwardConsoleTurn(eventFor(fetchFn))).status).toBe(503);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('refuses a conversation past its bound', async () => {
		const fetchFn = vi.fn();
		expect((await forwardConsoleTurn(eventFor(fetchFn, { body: 'x'.repeat(512 * 1024 + 1) }))).status).toBe(413);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("says the API's own refusal, and that the Console is off", async () => {
		const res = await forwardConsoleTurn(eventFor(vi.fn(async () => answer(503, { error: 'The Console is off: no OpenAI key is set.' }))));
		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ error: 'The Console is off: no OpenAI key is set.' });
	});

	it('answers 502 when the API is out of reach or answers oddly', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const gone = await forwardConsoleTurn(
			eventFor(
				vi.fn(async () => {
					throw new TypeError('fetch failed');
				})
			)
		);
		expect(gone.status).toBe(502);
		expect((await forwardConsoleTurn(eventFor(vi.fn(async () => new Response('<html>', { status: 500 }))))).status).toBe(502);
	});
});
