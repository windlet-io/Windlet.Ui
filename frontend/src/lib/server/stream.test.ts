import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { proxyEventStream } from './stream';
import { forgetSurfaces } from './surface';
import { accountManifest, answer, asFetch, servingApi } from './testApi';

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
const API = 'https://api.windlet.example';
const STREAM = `${API}/api/best/tenants/${ME}/events/stream`;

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
	forgetSurfaces();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('proxyEventStream', () => {
	it('refuses an anonymous visitor', async () => {
		expect((await proxyEventStream(eventFor(ME, {}))).status).toBe(401);
	});

	it("opens a workspace's stream for its member, and maps the API's refusal", async () => {
		env.WINDLET_API_URL = API;
		const SPACE = '00000000-0000-4000-8000-000000000002';
		const fetchFn = servingApi(API, SPACE, { [`${API}/api/best/tenants/${SPACE}/events/stream`]: () => new Response('{}', { status: 403 }) });
		expect((await proxyEventStream(eventFor(SPACE, { isAuthenticated: true, accountId: ME }, asFetch(fetchFn)))).status).toBe(403);
		expect(fetchFn.mock.calls.some(([url]) => String(url).endsWith(`/tenants/${SPACE}/events/stream`))).toBe(true);
	});

	it("relays the account's stream, found in its manifest, with the session and the resume point", async () => {
		env.WINDLET_API_URL = API;
		const body = new ReadableStream<Uint8Array>({
			start(c) {
				c.enqueue(new TextEncoder().encode('id: 7\ndata: {}\n\n'));
				c.close();
			}
		});
		const fetchFn = servingApi(API, ME, { [STREAM]: () => new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }) });
		const res = await proxyEventStream(eventFor(ME, { isAuthenticated: true, accountId: ME }, asFetch(fetchFn), '6'));
		expect(res.headers.get('Content-Type')).toBe('text/event-stream');
		expect(await res.text()).toContain('id: 7');
		const [url, init] = fetchFn.mock.calls.at(-1) as unknown as [string, RequestInit];
		expect(url).toBe(STREAM);
		const headers = new Headers(init.headers);
		expect(headers.get('Authorization')).toBe('Bearer jwt-1');
		expect(headers.get('Last-Event-ID')).toBe('6');
	});

	it("maps the API's 401 to a sign-in prompt, its 403 to not found and a failure to 502", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const owner = { isAuthenticated: true, accountId: ME };
		const streamAnswers = (status: number) => asFetch(servingApi(API, ME, { [STREAM]: () => new Response('', { status }) }));
		expect((await proxyEventStream(eventFor(ME, owner, streamAnswers(401)))).status).toBe(401);
		expect((await proxyEventStream(eventFor(ME, owner, streamAnswers(403)))).status).toBe(403);
		expect((await proxyEventStream(eventFor(ME, owner, streamAnswers(500)))).status).toBe(502);
		const down = asFetch(
			servingApi(API, ME, {
				[STREAM]: () => {
					throw new Error('socket hang up');
				}
			})
		);
		expect((await proxyEventStream(eventFor(ME, owner, down))).status).toBe(502);
	});

	it('is 502, with a log line, when the manifest has no stream', async () => {
		env.WINDLET_API_URL = API;
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const bare = accountManifest(API, ME);
		bare.best.capabilities = bare.best.capabilities.filter((c) => c.name !== 'io.best.agents.events');
		const fetchFn = servingApi(API, ME, { [`${API}/.well-known/best/${ME}`]: () => answer(200, bare) });
		const res = await proxyEventStream(eventFor(ME, { isAuthenticated: true, accountId: ME }, asFetch(fetchFn)));
		expect(res.status).toBe(502);
		expect(logged).toHaveBeenCalledWith(expect.stringContaining('io.best.agents.events'));
		expect(fetchFn.mock.calls.map(([url]) => url)).not.toContain(STREAM);
	});

	it("passes the message of the API's error envelope through", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const envelope = { error: { code: 'INVALID_PARAMETER', message: 'Last-Event-ID must be a number.' } };
		const refused = asFetch(servingApi(API, ME, { [STREAM]: () => answer(400, envelope) }));
		const res = await proxyEventStream(eventFor(ME, { isAuthenticated: true, accountId: ME }, refused, 'x'));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'Last-Event-ID must be a number.' });
	});
});
