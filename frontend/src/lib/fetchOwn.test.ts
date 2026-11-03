import { afterEach, describe, expect, it, vi } from 'vitest';
import { OwnFetchError, postOwn } from './fetchOwn';
import { currentTrail, forgetTrail } from './support';

afterEach(() => {
	vi.unstubAllGlobals();
	forgetTrail();
});

describe('postOwn', () => {
	it('posts the body as JSON to the page route with the session cookie, and answers what it served', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ id: 'a', correlationId: 'a' }), { status: 201 }));
		vi.stubGlobal('fetch', fetchFn);
		expect(await postOwn('/accounts/x/account', { action: 'revoke-key', keyId: 'default' })).toEqual({ id: 'a', correlationId: 'a' });
		const [path, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(path).toBe('/accounts/x/account');
		expect(init).toMatchObject({ method: 'POST', credentials: 'include', body: JSON.stringify({ action: 'revoke-key', keyId: 'default' }) });
		expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
	});

	it("throws the route's own words with its status when it refuses, and its own when it says nothing", async () => {
		vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Node: no node of this account with this name.' }), { status: 400 })));
		await expect(postOwn('/p', {})).rejects.toEqual(new OwnFetchError(400, 'Node: no node of this account with this name.'));
		vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 502 })));
		await expect(postOwn('/p', {})).rejects.toMatchObject({ status: 502, message: 'HTTP 502' });
	});

	it('leaves its action on the trail a support message carries, never its values, and nothing with no action', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 201 })));
		await postOwn('/accounts/a/account', { action: 'set-model-key', key: 'not-for-the-trail' });
		await postOwn('/accounts/a/account', { key: 'no-action' });
		expect(currentTrail()).toHaveLength(1);
		expect(currentTrail()[0]).toMatch(/^\d\d:\d\d:\d\d set-model-key$/);
	});
});
