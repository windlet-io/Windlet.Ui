import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FetchError } from './fetchTyped';
import { ACCOUNT_BOUND, apiErrorText, proxyRead, publicMenuUrls, readMenu, readMenuWithin, refusalOf, refuseAccount } from './proxy';
import { forgetSurfaces } from './surface';
import { accountManifest, answer, asFetch, serving, servingApi } from './testApi';

const env = vi.hoisted(() => ({ MOCK_MODE: '', WINDLET_API_URL: '', SITE_URL: '', BEST_ENDPOINT: '' }));

vi.mock('$app/env/private', () => ({
	get MOCK_MODE() {
		return env.MOCK_MODE;
	},
	get WINDLET_API_URL() {
		return env.WINDLET_API_URL;
	},
	get SITE_URL() {
		return env.SITE_URL;
	},
	get BEST_ENDPOINT() {
		return env.BEST_ENDPOINT;
	},
	HANKO_API_URL: ''
}));

const ME = '00000000-0000-4000-8000-000000000001';

function eventFor(accountId: string, locals: Partial<App.Locals>, fetchFn: typeof fetch = vi.fn()): RequestEvent {
	return {
		params: { accountId },
		locals: { isAuthenticated: false, accountId: '', userEmail: '', ...locals },
		url: new URL(`https://windlet.example/accounts/${accountId}`),
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request(`https://windlet.example/accounts/${accountId}`)
	} as unknown as RequestEvent;
}

afterEach(() => {
	forgetSurfaces();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	env.SITE_URL = '';
	env.BEST_ENDPOINT = '';
	vi.restoreAllMocks();
});

describe('refuseAccount', () => {
	it('refuses a malformed id as not found', async () => {
		const res = refuseAccount(eventFor('../etc', { isAuthenticated: true, accountId: ME }));
		expect(res?.status).toBe(404);
	});

	it("leaves another account's id to the API, which knows who is in a workspace", () => {
		expect(refuseAccount(eventFor('a-workspace', { isAuthenticated: true, accountId: ME }))).toBeNull();
	});

	it("refuses another account's id in mock mode, which has no other people", async () => {
		env.MOCK_MODE = 'true';
		const res = refuseAccount(eventFor('someone-else', { isAuthenticated: true, accountId: ME }));
		expect(res?.status).toBe(403);
		expect(await res?.json()).toEqual({ error: 'This is not your account.' });
	});

	it('lets an anonymous visitor and the owner through', () => {
		expect(refuseAccount(eventFor(ME, {}))).toBeNull();
		expect(refuseAccount(eventFor(ME, { isAuthenticated: true, accountId: ME }))).toBeNull();
	});
});

describe('proxyRead', () => {
	const API = 'https://api.windlet.example';
	const QUERIES = `${API}/api/best/tenants/${ME}/queries`;
	const read = { query: 'get-orders', mock: () => ({ orders: ['mock'] }), anonymous: { orders: [] } };
	const owner = { isAuthenticated: true, accountId: ME };

	it('answers an anonymous visitor with the empty shape, or 401 when the read is account-bound', async () => {
		const open = await proxyRead(eventFor(ME, {}), read);
		expect(await open.json()).toEqual({ orders: [] });
		const bound = await proxyRead(eventFor(ME, {}), { ...read, anonymous: ACCOUNT_BOUND });
		expect(bound.status).toBe(401);
	});

	it('serves the fixture in MOCK_MODE without touching the API', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		const res = await proxyRead(eventFor(ME, owner, fetchFn), read);
		expect(await res.json()).toEqual({ orders: ['mock'] });
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("runs the query by name on the account's surface, with the session and the params", async () => {
		env.WINDLET_API_URL = `${API}/`;
		const fetchFn = servingApi(API, ME, { [`${QUERIES}/get-orders?phase=running`]: () => answer(200, { orders: ['served'] }) });
		const res = await proxyRead(eventFor(ME, owner, asFetch(fetchFn)), { ...read, params: { phase: 'running', limit: undefined } });
		expect(await res.json()).toEqual({ orders: ['served'] });
		const [url, init] = fetchFn.mock.calls.at(-1) as unknown as [string, RequestInit];
		expect(url).toBe(`${QUERIES}/get-orders?phase=running`);
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
		expect(new Headers(init.headers).get('Accept')).toBe('application/json');
	});

	it('is 503 with no API configured', async () => {
		const res = await proxyRead(eventFor(ME, owner), read);
		expect(res.status).toBe(503);
	});

	it('is 502, with a log line, when the manifest lacks the queries', async () => {
		env.WINDLET_API_URL = API;
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const bare = accountManifest(API, ME);
		bare.best.capabilities = bare.best.capabilities.filter((c) => c.name !== 'io.best.agents.queries');
		const fetchFn = servingApi(API, ME, { [`${API}/.well-known/best/${ME}`]: () => answer(200, bare) });
		const res = await proxyRead(eventFor(ME, owner, asFetch(fetchFn)), read);
		expect(res.status).toBe(502);
		expect(await res.json()).toEqual({ error: 'The Windlet API did not answer. Try again in a moment.' });
		expect(logged).toHaveBeenCalledWith(expect.stringContaining('io.best.agents.queries'));
	});

	it("passes the API's refusal through with its text, and 502 when it does not answer", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const refused = servingApi(API, ME, { [`${QUERIES}/get-orders`]: () => answer(400, { error: { code: 'INVALID_PARAMETER', message: 'limit is at most 500.' } }) });
		const res = await proxyRead(eventFor(ME, owner, asFetch(refused)), read);
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'limit is at most 500.' });
		const down = servingApi(API, ME, { [`${QUERIES}/get-orders`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'boom' } }) });
		const res2 = await proxyRead(eventFor(ME, owner, asFetch(down)), read);
		expect(res2.status).toBe(502);
	});
});

describe('refusalOf', () => {
	it('maps 401 to a sign-in prompt and 403 and 404 to not found', async () => {
		expect(refusalOf(new FetchError(401, 'HTTP 401')).status).toBe(401);
		expect(await refusalOf(new FetchError(401, 'HTTP 401')).json()).toEqual({ error: 'Sign in to see this.' });
		expect(refusalOf(new FetchError(403, 'HTTP 403')).status).toBe(403);
		expect(await refusalOf(new FetchError(404, 'HTTP 404')).json()).toEqual({ error: 'Not found.' });
	});

	it("passes through only the message of BEST's error envelope, bounded", async () => {
		const res = refusalOf(new FetchError(400, 'HTTP 400', JSON.stringify({ error: { code: 'INVALID_PARAMETER', message: 'x'.repeat(400) } })));
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toHaveLength(300);
		expect(apiErrorText(new FetchError(429, 'HTTP 429', JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Slow down.', details: { retry_after: 3 } } })))).toBe('Slow down.');
		expect(apiErrorText(new FetchError(413, 'HTTP 413', '<html><body>Request Entity Too Large</body></html>'))).toBeNull();
		expect(apiErrorText(new FetchError(400, 'HTTP 400', JSON.stringify({ message: 'no' })))).toBeNull();
		expect(apiErrorText(new FetchError(400, 'HTTP 400', JSON.stringify({ error: 'a bare string' })))).toBeNull();
		expect(apiErrorText(new FetchError(400, 'HTTP 400', JSON.stringify({ error: { code: 'X', message: 1 } })))).toBeNull();
		expect(apiErrorText(new FetchError(400, 'HTTP 400', JSON.stringify({ error: null })))).toBeNull();
		expect(apiErrorText(new FetchError(400, 'HTTP 400', ''))).toBeNull();
		expect(await refusalOf(new FetchError(429, 'HTTP 429', 'slow down')).json()).toEqual({ error: 'The Windlet API refused this request.' });
	});

	it('answers 502 for anything that is not a refusal', () => {
		expect(refusalOf(new Error('socket hang up')).status).toBe(502);
		expect(refusalOf(new FetchError(504, 'timed out')).status).toBe(502);
	});
});

describe('readMenu', () => {
	const API = 'https://api.windlet.example';
	const MENU = { cloud: 'windlet', currency: 'EUR', sizes: [] };

	it("runs the public get-menu without a credential, and tells an unpublished menu from one it could not read", async () => {
		expect(await readMenu(vi.fn())).toEqual({ menu: null, unavailable: false });
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const down = servingApi(API, ME, { [`${API}/api/best/public/queries/get-menu`]: () => answer(503, {}) });
		expect(await readMenu(asFetch(down))).toEqual({ menu: null, unavailable: true });
		const up = servingApi(API, ME, { [`${API}/api/best/public/queries/get-menu`]: () => answer(200, MENU) });
		expect(await readMenu(asFetch(up))).toEqual({ menu: MENU, unavailable: false });
		const [, init] = up.mock.calls.at(-1) as unknown as [string, RequestInit];
		expect(new Headers(init.headers).get('Authorization')).toBeNull();
	});

	it('gives up on a menu that does not answer within its wait, saying it could not be read', async () => {
		env.WINDLET_API_URL = API;
		const hung = servingApi(API, ME, { [`${API}/api/best/public/queries/get-menu`]: () => new Promise<Response>(() => {}) });
		expect(await readMenuWithin(asFetch(hung), 20)).toEqual({ menu: null, unavailable: true });
		const up = servingApi(API, ME, { [`${API}/api/best/public/queries/get-menu`]: () => answer(200, MENU) });
		expect(await readMenuWithin(asFetch(up), 1000)).toEqual({ menu: MENU, unavailable: false });
	});

	it('serves the fixture in MOCK_MODE without discovery', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		expect((await readMenu(fetchFn)).menu?.sizes.length).toBeGreaterThan(0);
		expect(fetchFn).not.toHaveBeenCalled();
	});
});

describe('publicMenuUrls', () => {
	const API = 'http://windlet-api.windlet.svc.cluster.local:8080';

	it('names the public stream and the public get-menu on the platform origin the browser reaches the API at, never the API origin the server reads', async () => {
		env.BEST_ENDPOINT = 'https://windlet.io';
		expect(await publicMenuUrls(vi.fn())).toBeNull();
		env.WINDLET_API_URL = API;
		expect(await publicMenuUrls(asFetch(servingApi(API, ME)))).toEqual({
			stream: 'https://windlet.io/api/best/public/events/stream',
			menu: 'https://windlet.io/api/best/public/queries/get-menu'
		});
		env.BEST_ENDPOINT = 'http://localhost:5180';
		expect((await publicMenuUrls(asFetch(servingApi(API, ME))))?.stream).toBe('http://localhost:5180/api/best/public/events/stream');
		env.BEST_ENDPOINT = '';
		env.SITE_URL = 'https://windlet.io';
		expect((await publicMenuUrls(asFetch(servingApi(API, ME))))?.stream).toBe('https://windlet.io/api/best/public/events/stream');
	});

	it('names none without a public origin, so a site left on the placeholder keeps the menu it served rather than telling it unavailable', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = vi.fn();
		expect(await publicMenuUrls(fetchFn)).toBeNull();
		env.SITE_URL = 'https://windlet.example';
		env.BEST_ENDPOINT = 'https://windlet.example';
		expect(await publicMenuUrls(fetchFn)).toBeNull();
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('names none in MOCK_MODE or when the API cannot be read, so the page keeps the menu it was served', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		env.BEST_ENDPOINT = 'https://windlet.io';
		expect(await publicMenuUrls(asFetch(serving({ [`${API}/.well-known/best`]: () => answer(503, {}) })))).toBeNull();
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		expect(await publicMenuUrls(fetchFn)).toBeNull();
		expect(fetchFn).not.toHaveBeenCalled();
	});
});
