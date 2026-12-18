import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handle } from './hooks.server';
import { DELETE } from './routes/accounts/currentUser/+server';

vi.mock('$app/env/private', () => ({ MOCK_MODE: '', WINDLET_API_URL: 'http://localhost:5180', SITE_URL: '', BEST_ENDPOINT: '', WINDLET_GATEWAY_DOMAIN: '', HANKO_API_URL: 'https://hanko.example' }));

const ME = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let directoryAnswers: () => Response;

beforeEach(() => {
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
	vi.stubGlobal('fetch', async (url: string) =>
		url.endsWith('/directory/session') ? directoryAnswers() : url.endsWith('/sessions/validate') ? say(200, { is_valid: true }) : say(200, { user_id: OTHER, emails: [{ address: 'me@home.example', is_primary: true }] })
	);
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

async function visit(jar: Record<string, string>) {
	const event = {
		url: new URL('https://windlet.example/accounts'),
		locals: {},
		cookies: { get: (n: string) => jar[n], delete: (n: string) => delete jar[n] }
	} as unknown as RequestEvent;
	await handle({ event, resolve: () => new Response('') } as unknown as Parameters<typeof handle>[0]);
	return event.locals;
}

describe('who a request is from', () => {
	it('is the person the API says a company sign-in is, before Hanko', async () => {
		directoryAnswers = () => say(200, { account_id: ME, email: 'me@acme.example', provider: 'google' });
		expect(await visit({ 'windlet-session': 'd-1', hanko: 'h-1' })).toEqual({ accountId: ME, userEmail: 'me@acme.example', isAuthenticated: true, signedInWith: 'google', directoryToken: 'd-1' });
	});

	it('is the Hanko person once the API no longer takes the company sign-in, which is dropped', async () => {
		directoryAnswers = () => say(401, {});
		const jar = { 'windlet-session': 'forged', hanko: 'h-1' };
		expect(await visit(jar)).toMatchObject({ accountId: OTHER, signedInWith: null, directoryToken: undefined });
		expect(jar).toEqual({ hanko: 'h-1' });
		expect(await visit({ 'windlet-session': 'forged' })).toMatchObject({ accountId: '', isAuthenticated: false });
	});

	it('is nobody while the API does not answer, and the session is kept for when it does', async () => {
		directoryAnswers = () => say(503, {});
		const jar = { 'windlet-session': 'd-1' };
		expect((await visit(jar)).isAuthenticated).toBe(false);
		expect(jar).toEqual({ 'windlet-session': 'd-1' });
	});
});

it('logging out ends the company sign-in on every page', async () => {
	const ended = vi.fn();
	await DELETE({ cookies: { delete: ended } } as unknown as Parameters<typeof DELETE>[0]);
	expect(ended).toHaveBeenCalledWith('windlet-session', { path: '/' });
});
