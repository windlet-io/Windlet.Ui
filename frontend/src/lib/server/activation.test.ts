import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOCK_ACCOUNT_ID, MOCK_CONNECTION, MOCK_REGISTRATION_ID } from '#lib/mockFixtures.js';
import { decideRegistration, readRegistration } from './activation';
import { forgetMockState, mockAccount } from './mockData';
import { forgetSurfaces } from './surface';
import { COMMAND_ACCEPTED, GET_REGISTRATION, RATE_LIMITED, REGISTRATION_NOT_FOUND, WRONG_CODE } from './testAnswers';
import { answer, asFetch, servingApi } from './testApi';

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
const API = 'http://localhost:5180';
const QUERIES = `${API}/api/best/tenants/${ME}/queries`;
const COMMANDS = `${API}/api/best/tenants/${ME}/commands`;
const LOOKUP = `${QUERIES}/get-registration?userCode=XKCD-7946`;
const NO_PENDING = REGISTRATION_NOT_FOUND.error.message;

interface As {
	accountId?: string;
	isAuthenticated?: boolean;
}

function getFor(fetchFn: typeof fetch, search: string, as: As = {}): RequestEvent {
	const url = new URL(`https://windlet.example/accounts/${as.accountId ?? ME}/activate${search}`);
	return {
		params: { accountId: as.accountId ?? ME },
		locals: { isAuthenticated: as.isAuthenticated ?? true, accountId: ME, userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request(url)
	} as unknown as RequestEvent;
}

function postFor(fetchFn: typeof fetch, body: unknown, as: As = {}): RequestEvent {
	const url = new URL(`https://windlet.example/accounts/${as.accountId ?? ME}/activate`);
	return {
		params: { accountId: as.accountId ?? ME },
		locals: { isAuthenticated: as.isAuthenticated ?? true, accountId: ME, userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) })
	} as unknown as RequestEvent;
}

const sent = (fetchFn: ReturnType<typeof servingApi>) =>
	fetchFn.mock.calls.filter(([url]) => url === COMMANDS).map(([, init]) => JSON.parse((init as RequestInit).body as string) as { type: string; dataschema: string; data: Record<string, unknown> });

const approve = { action: 'approve', registrationId: GET_REGISTRATION.registrationId, userCode: 'XKCD-7946' };

afterEach(() => {
	forgetSurfaces();
	forgetMockState();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('reading the registration a code names', () => {
	it('runs get-registration by name with the code as the agent shows it, however it was typed', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [LOOKUP]: () => answer(200, GET_REGISTRATION) });
		const res = await readRegistration(getFor(asFetch(fetchFn), '?code=xkcd7946'));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual(GET_REGISTRATION);
		const [, init] = fetchFn.mock.calls.find(([url]) => url === LOOKUP) as unknown as [string, RequestInit];
		expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-1');
	});

	it("passes the API's own words through when the code names nothing pending, or too many were wrong", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		let refusal = answer(404, REGISTRATION_NOT_FOUND);
		const fetchFn = servingApi(API, ME, { [LOOKUP]: () => refusal });
		const missing = await readRegistration(getFor(asFetch(fetchFn), '?code=XKCD-7946'));
		expect(missing.status).toBe(404);
		expect(await missing.json()).toEqual({ error: NO_PENDING });
		refusal = new Response(JSON.stringify(RATE_LIMITED), { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '840' } });
		const limited = await readRegistration(getFor(asFetch(fetchFn), '?code=XKCD-7946'));
		expect(limited.status).toBe(429);
		expect(await limited.json()).toEqual({ error: RATE_LIMITED.error.message });
	});

	it('refuses without asking a code that is not one, another account, and an anonymous visitor', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME);
		expect((await readRegistration(getFor(asFetch(fetchFn), '?code=ABCD-EFGH'))).status).toBe(400);
		expect((await readRegistration(getFor(asFetch(fetchFn), ''))).status).toBe(400);
		expect((await readRegistration(getFor(asFetch(fetchFn), '?code=XKCD-7946', { accountId: 'someone-else' }))).status).toBe(403);
		expect((await readRegistration(getFor(asFetch(fetchFn), '?code=XKCD-7946', { isAuthenticated: false }))).status).toBe(401);
		expect(fetchFn).not.toHaveBeenCalled();
	});
});

describe('deciding a registration', () => {
	it('approves with approve-registration, naming the registration, the account and the code, and answers 201', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, COMMAND_ACCEPTED) });
		const res = await decideRegistration(postFor(asFetch(fetchFn), { ...approve, userCode: 'xkcd 7946', reason: 'not sent on an approval' }));
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual(COMMAND_ACCEPTED);
		expect(sent(fetchFn)).toMatchObject([
			{ type: 'ApproveRegistration', dataschema: 'approve-registration/1.0', data: { CorrelationId: GET_REGISTRATION.registrationId, TenantId: ME, UserCode: 'XKCD-7946' } }
		]);
		expect(sent(fetchFn)[0]?.data).not.toHaveProperty('Reason');
	});

	it('denies with deny-registration, with the reason cleaned and capped, or without one', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, COMMAND_ACCEPTED) });
		expect((await decideRegistration(postFor(asFetch(fetchFn), { ...approve, action: 'deny', reason: `  I did\u0007 not ask for this ${'x'.repeat(600)}` }))).status).toBe(201);
		expect((await decideRegistration(postFor(asFetch(fetchFn), { ...approve, action: 'deny', reason: '   ' }))).status).toBe(201);
		const [withReason, without] = sent(fetchFn);
		expect(withReason).toMatchObject({ type: 'DenyRegistration', dataschema: 'deny-registration/1.0', data: { CorrelationId: GET_REGISTRATION.registrationId, TenantId: ME, UserCode: 'XKCD-7946' } });
		expect(withReason?.data.Reason).toHaveLength(500);
		expect(String(withReason?.data.Reason)).toMatch(/^I did not ask for this x+$/);
		expect(without?.data).not.toHaveProperty('Reason');
	});

	it('never sends a decision with a field it refuses', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, COMMAND_ACCEPTED) });
		const refused = [
			{ ...approve, action: 'revoke' },
			{ ...approve, action: undefined },
			{ ...approve, registrationId: 'not-a-registration' },
			{ ...approve, registrationId: 42 },
			{ ...approve, userCode: 'ABCD-EFGH' },
			{ ...approve, userCode: undefined },
			{ ...approve, action: 'deny', reason: 7 },
			{ ...approve, action: 'deny', reason: 'half a pair \ud800' },
			'not json',
			[]
		];
		for (const body of refused) expect((await decideRegistration(postFor(asFetch(fetchFn), body))).status).toBe(400);
		expect((await decideRegistration(postFor(asFetch(fetchFn), approve, { accountId: 'someone-else' }))).status).toBe(403);
		expect((await decideRegistration(postFor(asFetch(fetchFn), approve, { isAuthenticated: false }))).status).toBe(401);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("passes the API's own words through for a wrong code and for too many", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		let refusal = answer(404, WRONG_CODE);
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => refusal });
		const wrong = await decideRegistration(postFor(asFetch(fetchFn), approve));
		expect(wrong.status).toBe(404);
		expect(await wrong.json()).toEqual({ error: WRONG_CODE.error.message });
		refusal = answer(429, RATE_LIMITED);
		const limited = await decideRegistration(postFor(asFetch(fetchFn), { ...approve, action: 'deny' }));
		expect(limited.status).toBe(429);
		expect(await limited.json()).toEqual({ error: RATE_LIMITED.error.message });
	});
});

describe('activation in MOCK_MODE', () => {
	it('names the fixture registration behind its one code and nothing behind any other, without discovery', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		const found = await readRegistration(getFor(fetchFn, '?code=xkcd-7946'));
		expect(found.status).toBe(200);
		expect(await found.json()).toMatchObject({ registrationId: MOCK_REGISTRATION_ID, connection: MOCK_CONNECTION, userCode: 'XKCD-7946', credentialLifetime: 'durable' });
		const other = await readRegistration(getFor(fetchFn, '?code=CDFG-HJKM'));
		expect(other.status).toBe(404);
		expect(await other.json()).toEqual({ error: NO_PENDING });
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("approving gives the account an agent key labelled with the connection's name and spends the code", async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		const before = mockAccount(MOCK_ACCOUNT_ID).keys.filter((k) => k.kind === 'agent');
		expect(before.map((k) => k.label)).not.toContain(MOCK_CONNECTION);
		const decided = { action: 'approve', registrationId: MOCK_REGISTRATION_ID, userCode: 'XKCD-7946' };
		expect((await decideRegistration(postFor(fetchFn, { ...decided, userCode: 'CDFG-HJKM' }))).status).toBe(404);
		const res = await decideRegistration(postFor(fetchFn, decided));
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual({ id: expect.any(String), correlationId: MOCK_REGISTRATION_ID });
		const agents = mockAccount(MOCK_ACCOUNT_ID).keys.filter((k) => k.kind === 'agent');
		expect(agents).toEqual([{ id: 'default', label: MOCK_CONNECTION, kind: 'agent', created_at: expect.any(String), last_used_at: null }]);
		expect((await readRegistration(getFor(fetchFn, '?code=XKCD-7946'))).status).toBe(404);
		expect((await decideRegistration(postFor(fetchFn, decided))).status).toBe(404);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('denying changes nothing on the account', async () => {
		env.MOCK_MODE = 'true';
		const before = mockAccount(MOCK_ACCOUNT_ID, 0);
		const res = await decideRegistration(postFor(vi.fn(), { action: 'deny', registrationId: MOCK_REGISTRATION_ID, userCode: 'XKCD7946', reason: 'no' }));
		expect(res.status).toBe(201);
		expect(mockAccount(MOCK_ACCOUNT_ID, 0)).toEqual(before);
	});
});
