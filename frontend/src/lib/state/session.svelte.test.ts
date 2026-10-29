import { afterEach, describe, expect, it, vi } from 'vitest';
import { recheckSession, session, setUser, whenSessionRenewed } from './session.svelte';

const signedIn = (isAuthenticated: boolean): Response =>
	new Response(JSON.stringify({ isAuthenticated, accountId: 'acc', userEmail: 'a@example.com' }), { headers: { 'Content-Type': 'application/json' } });

const settled = async (p: Promise<void>): Promise<boolean> => {
	let done = false;
	void p.then(() => (done = true));
	await new Promise((resolve) => setTimeout(resolve, 0));
	return done;
};

afterEach(() => {
	vi.unstubAllGlobals();
	setUser(null);
	session.expired = false;
});

describe('waiting for a renewed session', () => {
	it('settles at once while the session holds, and when its signal is aborted while the session is still expired', async () => {
		expect(await settled(whenSessionRenewed(new AbortController().signal))).toBe(true);
		session.expired = true;
		const controller = new AbortController();
		const waiting = whenSessionRenewed(controller.signal);
		expect(await settled(waiting)).toBe(false);
		controller.abort();
		expect(await settled(waiting)).toBe(true);
		expect(session.expired).toBe(true);
	});

	it('settles when a recheck finds the person signed in again, not when it finds the session still expired', async () => {
		let authenticated = false;
		vi.stubGlobal('document', {});
		vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(signedIn(authenticated))));
		setUser({ accountId: 'acc', email: 'a@example.com', authenticated: true });
		await recheckSession();
		expect(session.expired).toBe(true);
		const waiting = whenSessionRenewed(new AbortController().signal);
		await recheckSession();
		expect(await settled(waiting)).toBe(false);
		authenticated = true;
		await recheckSession();
		expect(await settled(waiting)).toBe(true);
	});
});
