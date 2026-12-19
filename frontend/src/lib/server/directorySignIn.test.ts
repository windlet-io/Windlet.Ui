import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ATTEMPT_COOKIE, finishSignIn, forgetOffered, NOT_FINISHED, readOffered, REFUSED_COOKIE, startSignIn } from './directorySignIn';
import { FetchError, withSession } from './fetchTyped';
import { refusalOf } from './proxy';
import { DIRECTORY_COOKIE, resolveDirectory } from './session';
import { answer, asFetch, serving } from './testApi';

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
	WINDLET_GATEWAY_DOMAIN: '',
	HANKO_API_URL: ''
}));

const API = 'http://localhost:5180';
const DOOR = `${API}/api/best/auth/directory`;
const ME = '00000000-0000-4000-8000-000000000001';
const SPACE = '00000000-0000-4000-8000-000000000002';

function browser(fetchFn: typeof fetch, path: string, jar: Record<string, string> = {}, body?: unknown, type = 'application/json') {
	const url = new URL(`https://windlet.example${path}`);
	const options: Record<string, Record<string, unknown>> = {};
	const event = {
		url,
		fetch: fetchFn,
		locals: {},
		getClientAddress: () => '203.0.113.7',
		cookies: {
			get: (name: string) => jar[name],
			set: (name: string, value: string, o: Record<string, unknown>) => ((jar[name] = value), (options[name] = o)),
			delete: (name: string) => delete jar[name]
		},
		request: new Request(url, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) })
	} as unknown as RequestEvent;
	return { event, jar, options };
}

const posted = (fetchFn: ReturnType<typeof serving>) => fetchFn.mock.calls.map(([url, init]) => ({ url, headers: new Headers((init as RequestInit).headers), body: JSON.parse(((init as RequestInit).body as string) ?? 'null') as unknown }));

beforeEach(() => {
	env.WINDLET_API_URL = API;
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
	forgetOffered();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('the session of a company sign-in', () => {
	it('is the one sent, before Hanko', () => {
		const cookies = { get: (n: string) => (n === 'hanko' ? 'hanko-1' : 'unchecked') };
		expect(withSession({ cookies, locals: { directoryToken: 'checked' } }).get('authorization')).toBe('Bearer checked');
		expect(withSession({ cookies, locals: {} }).get('authorization')).toBe('Bearer hanko-1');
		expect(withSession({ cookies: { get: () => undefined }, locals: {} }).get('authorization')).toBeNull();
	});

	it('is whose the API says, never what the cookie says of itself', async () => {
		const ended = vi.fn();
		const held = (status: number, body: unknown) => resolveDirectory(asFetch(serving({ [`${DOOR}/session`]: () => answer(status, body) })), 'token-1', ended);
		expect(await held(200, { account_id: ME, email: 'maria@acme.example', provider: 'microsoft' })).toEqual({ accountId: ME, userEmail: 'maria@acme.example', provider: 'microsoft' });
		expect(await held(200, { account_id: '../x', provider: 'microsoft' })).toBeNull();
		expect(await held(503, {})).toBeNull();
		expect(ended).not.toHaveBeenCalled();
		expect(await held(401, {})).toBeNull();
		expect(ended).toHaveBeenCalledOnce();
	});
});

describe('what the sign-in form offers', () => {
	it('is what some workspace has connected, beside what an owner can connect, asked once a minute', async () => {
		const api = serving({ [DOOR]: () => answer(200, { providers: ['microsoft', 'google', 'other'], connected: ['microsoft', 'other'] }) });
		expect(await (await readOffered(browser(asFetch(api), '/signin').event)).json()).toEqual({ providers: ['microsoft', 'google'], connected: ['microsoft'] });
		await readOffered(browser(asFetch(api), '/signin').event);
		expect(api).toHaveBeenCalledTimes(1);
	});

	it('stays what it last was while the API cannot say', async () => {
		vi.useFakeTimers();
		try {
			await readOffered(browser(asFetch(serving({ [DOOR]: () => answer(200, { providers: ['microsoft'], connected: ['microsoft'] }) })), '/signin').event);
			vi.advanceTimersByTime(61_000);
			const down = serving({ [DOOR]: () => answer(503, {}) });
			expect(await (await readOffered(browser(asFetch(down), '/signin').event)).json()).toEqual({ providers: ['microsoft'], connected: ['microsoft'] });
			expect(down).toHaveBeenCalled();
		} finally {
			vi.useRealTimers();
		}
	});

	it('is nothing when the API never said, or in mock mode', async () => {
		expect(await (await readOffered(browser(asFetch(serving({})), '/signin').event)).json()).toEqual({ providers: [], connected: [] });
		env.MOCK_MODE = 'true';
		expect(await (await readOffered(browser(asFetch(serving({})), '/signin').event)).json()).toEqual({ providers: [], connected: [] });
	});
});

describe('starting a sign-in', () => {
	it('keeps the attempt where the page cannot read it and answers the provider', async () => {
		const api = serving({ [`${DOOR}/start`]: () => answer(200, { url: 'https://login.microsoftonline.com/x', attempt: 'sealed', expires_in: 600 }) });
		const { event, jar, options } = browser(asFetch(api), '/signin', { hanko: 'hanko-1' }, { provider: 'microsoft', intent: 'connect', workspace: SPACE });
		expect(await (await startSignIn(event)).json()).toEqual({ url: 'https://login.microsoftonline.com/x' });
		expect(JSON.parse(jar[ATTEMPT_COOKIE]!)).toEqual({ attempt: 'sealed', next: `/accounts/${SPACE}/members` });
		expect(options[ATTEMPT_COOKIE]).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/signin/callback', maxAge: 600 });
		const [sent] = posted(api);
		expect(sent?.body).toEqual({ provider: 'microsoft', intent: 'connect', workspace: SPACE });
		expect([sent?.headers.get('authorization'), sent?.headers.get('x-forwarded-for')]).toEqual(['Bearer hanko-1', '203.0.113.7']);
	});

	it('refuses what no button sends, and says what the API refused', async () => {
		const api = serving({ [`${DOOR}/start`]: () => answer(400, { error: { code: 'SIGN_IN_REFUSED', message: 'Disconnect it first.' } }) });
		for (const body of [null, { provider: 'other', intent: 'link' }, { provider: 'google', intent: 'else' }, { provider: 'google', intent: 'connect' }])
			expect((await startSignIn(browser(asFetch(api), '/signin', {}, body).event)).status).toBe(400);
		expect((await startSignIn(browser(asFetch(api), '/signin', {}, { provider: 'google', intent: 'link' }, 'text/plain').event)).status).toBe(415);
		expect(api).not.toHaveBeenCalled();
		const refused = await startSignIn(browser(asFetch(api), '/signin', {}, { provider: 'google', intent: 'link', workspace: SPACE }).event);
		expect([refused.status, await refused.json()]).toEqual([400, { error: 'Disconnect it first.' }]);
	});

	it('comes back only to a page of its own', async () => {
		const api = serving({ [`${DOOR}/start`]: () => answer(200, { url: 'https://x', attempt: 'sealed', expires_in: 600 }) });
		const nextOf = async (returnTo: string) => {
			const { event, jar } = browser(asFetch(api), '/signin', {}, { provider: 'google', intent: 'sign-in', returnTo });
			await startSignIn(event);
			return (JSON.parse(jar[ATTEMPT_COOKIE]!) as { next: string }).next;
		};
		expect(await nextOf('/activate?code=ABCD-EFGH')).toBe('/activate?code=ABCD-EFGH');
		expect(await nextOf('https://evil.example')).toBe('');
	});
});

describe('coming back from the provider', () => {
	const kept = (next = '') => ({ [ATTEMPT_COOKIE]: JSON.stringify({ attempt: 'sealed', next }) });

	it('keeps the session the API answers, and opens the workspace', async () => {
		const api = serving({ [`${DOOR}/complete`]: () => answer(200, { access_token: 'session-1', expires_in: 43200, workspace_id: SPACE }) });
		const { event, jar, options } = browser(asFetch(api), '/signin/callback?code=c-1&state=s-1', kept());
		const back = await finishSignIn(event);
		expect([back.status, back.headers.get('location')]).toEqual([303, `/accounts/${SPACE}`]);
		expect([jar[DIRECTORY_COOKIE], jar[ATTEMPT_COOKIE]]).toEqual(['session-1', undefined]);
		expect(options[DIRECTORY_COOKIE]).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/', maxAge: 43200 });
		expect(posted(api)[0]?.body).toEqual({ attempt: 'sealed', state: 's-1', code: 'c-1' });
	});

	it('goes to no page but its own, whatever the cookie holds', async () => {
		const api = serving({ [`${DOOR}/complete`]: () => answer(200, { access_token: 'session-1', expires_in: 60, workspace_id: SPACE }) });
		for (const next of ['https://evil.example', '//evil.example', '/accountsevil'])
			expect((await finishSignIn(browser(asFetch(api), '/signin/callback?code=c&state=s', kept(next)).event)).headers.get('location')).toBe(`/accounts/${SPACE}`);
	});

	it('says in words why nobody was signed in, never out of the address', async () => {
		const api = serving({ [`${DOOR}/complete`]: () => answer(400, { error: { code: 'SIGN_IN_REFUSED', message: 'You were removed.' } }) });
		const refusedWith = async (path: string, jar: Record<string, string>) => {
			const b = browser(asFetch(api), path, jar);
			const back = await finishSignIn(b.event);
			expect([back.status, back.headers.get('location'), b.jar[DIRECTORY_COOKIE]]).toEqual([303, '/signin/refused', undefined]);
			return b.jar[REFUSED_COOKIE];
		};
		expect(await refusedWith('/signin/callback?code=c&state=s', kept())).toBe('You were removed.');
		expect(await refusedWith('/signin/callback?error=access_denied&error_description=Call+this+number', kept())).toContain('cancelled');
		expect(await refusedWith('/signin/callback?error=server_error&error_description=Call+this+number', kept())).toBe(NOT_FINISHED);
		expect(await refusedWith('/signin/callback?code=c&state=s', {})).toBe(NOT_FINISHED);
		expect(await refusedWith('/signin/callback?code=c', kept())).toBe(NOT_FINISHED);
	});
});

describe('a workspace entered with its company account', () => {
	it('names the provider to sign in with', async () => {
		const refused = refusalOf(new FetchError(403, 'HTTP 403', JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Sign in with Google to open it.', details: { sign_in_with: 'google' } } })));
		expect([refused.status, await refused.json()]).toEqual([403, { error: 'Sign in with Google to open it.', signInWith: 'google' }]);
		expect(await refusalOf(new FetchError(403, 'HTTP 403', '{"error":{"code":"FORBIDDEN","message":"No."}}')).json()).toEqual({ error: 'Not found.' });
	});
});
