import { afterEach, describe, expect, it, vi } from 'vitest';
import { accountSurface, forgetSurfaces, publicSurface, SurfaceError } from './surface';

const ORIGIN = 'http://localhost:5180';
const ACCOUNT = '00000000-0000-4000-8000-0000000000aa';

const queries = (service: string) => ({
	name: 'io.best.agents.queries',
	version: '0.9.19',
	service,
	endpoints: [
		{ method: 'GET', path: '/queries' },
		{ method: 'GET', path: '/queries/{schema}/{version}' },
		{ method: 'GET', path: '/queries/{schema}' }
	]
});

const ROOT = {
	best: {
		version: '0.9.19',
		authentication: { type: 'apiKey', in: 'header', scheme: 'X-Api-Key', tokenUrl: `${ORIGIN}/api/best/auth/token`, deviceAuthorizationUrl: `${ORIGIN}/api/best/auth/device` },
		services: {
			'io.windlet.platform': { version: '0.9.19', http: { endpoint: `${ORIGIN}/api/best/tenants` } },
			'io.windlet.public': { version: '0.9.19', authentication: { type: 'none' }, http: { endpoint: `${ORIGIN}/api/best/public` } }
		},
		capabilities: [queries('io.windlet.public')],
		tenants: { manifest: `${ORIGIN}/.well-known/best/{tenantId}` }
	}
};

const ACCOUNT_MANIFEST = {
	best: {
		version: '0.9.19',
		services: { 'io.windlet.platform': { version: '0.9.19', http: { endpoint: `${ORIGIN}/api/best/tenants/${ACCOUNT}` } } },
		capabilities: [
			{
				name: 'io.best.agents.commands',
				version: '0.9.19',
				service: 'io.windlet.platform',
				endpoints: [
					{ method: 'GET', path: '/commands' },
					{ method: 'POST', path: '/commands' },
					{ method: 'GET', path: '/commands/{schema}/{version}' }
				]
			},
			queries('io.windlet.platform'),
			{
				name: 'io.best.agents.workflows',
				version: '0.9.19',
				service: 'io.windlet.platform',
				endpoints: [
					{ method: 'GET', path: '/workflows' },
					{ method: 'GET', path: '/workflows/{id}' }
				]
			},
			{
				name: 'io.best.agents.events',
				version: '0.9.19',
				service: 'io.windlet.platform',
				endpoints: [
					{ method: 'GET', path: '/events' },
					{ method: 'GET', path: '/events/stream' }
				],
				push: { sse: true }
			}
		]
	}
};

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function serving(manifests: Record<string, () => Response>) {
	return vi.fn(async (url: string) => manifests[url]?.() ?? answer(404, { error: { code: 'NOT_FOUND', message: 'No such page.' } }));
}

const asFetch = (f: ReturnType<typeof serving>) => f as unknown as typeof fetch;

afterEach(() => {
	forgetSurfaces();
});

describe('publicSurface', () => {
	it('reads the root manifest and names a public query by its service and capability', async () => {
		const fetchFn = serving({ [`${ORIGIN}/.well-known/best`]: () => answer(200, ROOT) });
		const surface = await publicSurface(asFetch(fetchFn), ORIGIN);
		expect(surface.query('get-menu')).toBe(`${ORIGIN}/api/best/public/queries/get-menu`);
		const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(new Headers(init.headers).get('Accept')).toBe('application/json');
	});

	it('reads the root manifest once per process', async () => {
		const fetchFn = serving({ [`${ORIGIN}/.well-known/best`]: () => answer(200, ROOT) });
		await publicSurface(asFetch(fetchFn), ORIGIN);
		await publicSurface(asFetch(fetchFn), ORIGIN);
		expect(fetchFn).toHaveBeenCalledTimes(1);
	});

	it('does not keep a failed read', async () => {
		let up = false;
		const fetchFn = serving({ [`${ORIGIN}/.well-known/best`]: () => (up ? answer(200, ROOT) : answer(503, {})) });
		await expect(publicSurface(asFetch(fetchFn), ORIGIN)).rejects.toBeInstanceOf(SurfaceError);
		up = true;
		expect((await publicSurface(asFetch(fetchFn), ORIGIN)).query('get-menu')).toBe(`${ORIGIN}/api/best/public/queries/get-menu`);
		expect(fetchFn).toHaveBeenCalledTimes(2);
	});

	it('reports a manifest without the public service or its queries as the API not answering', async () => {
		const noService = { best: { ...ROOT.best, services: { 'io.windlet.platform': ROOT.best.services['io.windlet.platform'] } } };
		const noQueries = { best: { ...ROOT.best, capabilities: [] } };
		for (const manifest of [noService, noQueries, { best: {} }, [], 'html']) {
			forgetSurfaces();
			const fetchFn = serving({ [`${ORIGIN}/.well-known/best`]: () => answer(200, manifest) });
			await expect(publicSurface(asFetch(fetchFn), ORIGIN)).rejects.toBeInstanceOf(SurfaceError);
		}
	});

	it('reads again a manifest that lacked what the page needs', async () => {
		let manifest: unknown = { best: { ...ROOT.best, capabilities: [] } };
		const fetchFn = serving({ [`${ORIGIN}/.well-known/best`]: () => answer(200, manifest) });
		await expect(publicSurface(asFetch(fetchFn), ORIGIN)).rejects.toBeInstanceOf(SurfaceError);
		manifest = ROOT;
		expect((await publicSurface(asFetch(fetchFn), ORIGIN)).query('get-menu')).toBe(`${ORIGIN}/api/best/public/queries/get-menu`);
	});

	it('refuses an endpoint off the API origin, so nothing is sent elsewhere', async () => {
		const elsewhere = { best: { ...ROOT.best, services: { ...ROOT.best.services, 'io.windlet.public': { http: { endpoint: 'https://elsewhere.example/api/best/public' } } } } };
		const fetchFn = serving({ [`${ORIGIN}/.well-known/best`]: () => answer(200, elsewhere) });
		await expect(publicSurface(asFetch(fetchFn), ORIGIN)).rejects.toBeInstanceOf(SurfaceError);
	});
});

describe('accountSurface', () => {
	const both = () =>
		serving({
			[`${ORIGIN}/.well-known/best`]: () => answer(200, ROOT),
			[`${ORIGIN}/.well-known/best/${ACCOUNT}`]: () => answer(200, ACCOUNT_MANIFEST)
		});

	it("reads the account's manifest where the root manifest says and names its queries, commands and stream", async () => {
		const surface = await accountSurface(asFetch(both()), ORIGIN, ACCOUNT);
		const base = `${ORIGIN}/api/best/tenants/${ACCOUNT}`;
		expect(surface.query('get-orders')).toBe(`${base}/queries/get-orders`);
		expect(surface.query('get-usage', { from: '2026-10-16T00:00:00Z', to: undefined })).toBe(`${base}/queries/get-usage?from=2026-10-16T00%3A00%3A00Z`);
		expect(surface.query('get-node', { node: 'node a/1' })).toBe(`${base}/queries/get-node?node=node+a%2F1`);
		expect(surface.commands).toBe(`${base}/commands`);
		expect(surface.events).toBe(`${base}/events/stream`);
	});

	it('reads each manifest once, and each account once', async () => {
		const fetchFn = both();
		await accountSurface(asFetch(fetchFn), ORIGIN, ACCOUNT);
		await accountSurface(asFetch(fetchFn), ORIGIN, ACCOUNT);
		await publicSurface(asFetch(fetchFn), ORIGIN);
		expect(fetchFn.mock.calls.map(([url]) => url)).toEqual([`${ORIGIN}/.well-known/best`, `${ORIGIN}/.well-known/best/${ACCOUNT}`]);
	});

	it("does not keep a failed read of the account's manifest", async () => {
		let up = false;
		const fetchFn = serving({
			[`${ORIGIN}/.well-known/best`]: () => answer(200, ROOT),
			[`${ORIGIN}/.well-known/best/${ACCOUNT}`]: () => (up ? answer(200, ACCOUNT_MANIFEST) : answer(500, {}))
		});
		await expect(accountSurface(asFetch(fetchFn), ORIGIN, ACCOUNT)).rejects.toBeInstanceOf(SurfaceError);
		up = true;
		expect((await accountSurface(asFetch(fetchFn), ORIGIN, ACCOUNT)).commands).toBe(`${ORIGIN}/api/best/tenants/${ACCOUNT}/commands`);
	});

	it('reports a missing capability or endpoint as the API not answering', async () => {
		const without = (name: string) => ({ best: { ...ACCOUNT_MANIFEST.best, capabilities: ACCOUNT_MANIFEST.best.capabilities.filter((c) => c.name !== name) } });
		const noStream = {
			best: {
				...ACCOUNT_MANIFEST.best,
				capabilities: ACCOUNT_MANIFEST.best.capabilities.map((c) => (c.name === 'io.best.agents.events' ? { ...c, endpoints: [{ method: 'GET', path: '/events' }] } : c))
			}
		};
		const noTenants = { best: { ...ROOT.best, tenants: undefined } };
		for (const [root, account] of [
			[ROOT, without('io.best.agents.commands')],
			[ROOT, without('io.best.agents.queries')],
			[ROOT, noStream],
			[noTenants, ACCOUNT_MANIFEST]
		]) {
			forgetSurfaces();
			const fetchFn = serving({ [`${ORIGIN}/.well-known/best`]: () => answer(200, root), [`${ORIGIN}/.well-known/best/${ACCOUNT}`]: () => answer(200, account) });
			await expect(accountSurface(asFetch(fetchFn), ORIGIN, ACCOUNT)).rejects.toBeInstanceOf(SurfaceError);
		}
	});

	it('reports a timeout or a dropped connection as the API not answering', async () => {
		const down = vi.fn(async () => {
			throw new Error('socket hang up');
		});
		await expect(accountSurface(down as unknown as typeof fetch, ORIGIN, ACCOUNT)).rejects.toBeInstanceOf(SurfaceError);
	});
});
