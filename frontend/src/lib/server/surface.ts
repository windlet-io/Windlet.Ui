import { fetchTyped } from './fetchTyped';

export class SurfaceError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'SurfaceError';
	}
}

export type QueryParams = Record<string, string | undefined>;

export interface PublicSurface {
	query(name: string, params?: QueryParams): string;
}

export interface RootSurface extends PublicSurface {
	events: string | null;
}

export interface AccountSurface extends PublicSurface {
	commands: string;
	events: string;
}

interface Endpoint {
	method?: unknown;
	path?: unknown;
}

interface Capability {
	name?: unknown;
	service?: unknown;
	endpoints?: unknown;
}

interface Best {
	services?: Record<string, { http?: { endpoint?: unknown } }>;
	capabilities?: unknown;
	tenants?: { manifest?: unknown };
}

const MANIFEST_PATH = '/.well-known/best';
const PUBLIC_SERVICE = 'io.windlet.public';
const PLATFORM_SERVICE = 'io.windlet.platform';
const QUERIES = 'io.best.agents.queries';
const COMMANDS = 'io.best.agents.commands';
const EVENTS = 'io.best.agents.events';
const MAX_ACCOUNTS = 1000;

interface Root {
	public: RootSurface;
	accountManifest: (accountId: string) => string;
}

const roots = new Map<string, Promise<Root>>();
const accounts = new Map<string, Promise<AccountSurface>>();

export function forgetSurfaces(): void {
	roots.clear();
	accounts.clear();
}

function cached<T>(map: Map<string, Promise<T>>, key: string, read: () => Promise<T>): Promise<T> {
	const hit = map.get(key);
	if (hit) return hit;
	if (map.size >= MAX_ACCOUNTS) map.delete(map.keys().next().value as string);
	const pending = read();
	map.set(key, pending);
	pending.catch(() => {
		if (map.get(key) === pending) map.delete(key);
	});
	return pending;
}

function onOrigin(url: unknown, origin: string, what: string): string {
	if (typeof url !== 'string') throw new SurfaceError(`the manifest names no ${what}`);
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		throw new SurfaceError(`the manifest's ${what} is not a URL`);
	}
	if (parsed.origin !== new URL(origin).origin) throw new SurfaceError(`the manifest's ${what} is off the API's origin`);
	return url.replace(/\/$/, '');
}

async function readManifest(fetchFn: typeof fetch, url: string): Promise<Best> {
	let body: unknown;
	try {
		body = await fetchTyped<unknown>(fetchFn, url, { headers: { Accept: 'application/json' } });
	} catch (err) {
		throw new SurfaceError(`${url}: ${err instanceof Error ? err.message : String(err)}`);
	}
	const best = body && typeof body === 'object' && !Array.isArray(body) ? (body as { best?: unknown }).best : null;
	if (!best || typeof best !== 'object') throw new SurfaceError(`${url} is not a BEST manifest`);
	return best as Best;
}

function endpointOf(best: Best, origin: string, service: string, capability: string, method: string, template: string): string {
	const base = onOrigin(best.services?.[service]?.http?.endpoint, origin, `${service} endpoint`);
	const capabilities = Array.isArray(best.capabilities) ? (best.capabilities as Capability[]) : [];
	const found = capabilities.find((c) => c && c.name === capability && c.service === service);
	if (!found) throw new SurfaceError(`the manifest has no ${capability} on ${service}`);
	const endpoints = Array.isArray(found.endpoints) ? (found.endpoints as Endpoint[]) : [];
	if (!endpoints.some((e) => e && e.method === method && e.path === template)) throw new SurfaceError(`${capability} on ${service} has no ${method} ${template}`);
	return `${base}${template}`;
}

function queriesAt(template: string): (name: string, params?: QueryParams) => string {
	return (name, params = {}) => {
		const search = new URLSearchParams();
		for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') search.set(key, value);
		const url = template.replace('{schema}', encodeURIComponent(name));
		return search.size > 0 ? `${url}?${search}` : url;
	};
}

function rootOf(fetchFn: typeof fetch, origin: string): Promise<Root> {
	return cached(roots, origin, async () => {
		const best = await readManifest(fetchFn, `${origin}${MANIFEST_PATH}`);
		const template = onOrigin(best.tenants?.manifest, origin, 'account manifest');
		if (!template.includes('{tenantId}')) throw new SurfaceError('the manifest names no account manifest');
		return {
			public: {
				query: queriesAt(endpointOf(best, origin, PUBLIC_SERVICE, QUERIES, 'GET', '/queries/{schema}')),
				events: optionalEndpointOf(best, origin, PUBLIC_SERVICE, EVENTS, 'GET', '/events/stream')
			},
			accountManifest: (accountId) => template.replace('{tenantId}', encodeURIComponent(accountId))
		};
	});
}

function optionalEndpointOf(best: Best, origin: string, service: string, capability: string, method: string, template: string): string | null {
	try {
		return endpointOf(best, origin, service, capability, method, template);
	} catch (err) {
		if (err instanceof SurfaceError) return null;
		throw err;
	}
}

export async function publicSurface(fetchFn: typeof fetch, origin: string): Promise<RootSurface> {
	const root = await rootOf(fetchFn, origin);
	if (!root.public.events) roots.delete(origin);
	return root.public;
}

export function accountSurface(fetchFn: typeof fetch, origin: string, accountId: string): Promise<AccountSurface> {
	return cached(accounts, `${origin} ${accountId}`, async () => {
		const root = await rootOf(fetchFn, origin);
		const best = await readManifest(fetchFn, root.accountManifest(accountId));
		return {
			query: queriesAt(endpointOf(best, origin, PLATFORM_SERVICE, QUERIES, 'GET', '/queries/{schema}')),
			commands: endpointOf(best, origin, PLATFORM_SERVICE, COMMANDS, 'POST', '/commands'),
			events: endpointOf(best, origin, PLATFORM_SERVICE, EVENTS, 'GET', '/events/stream')
		};
	});
}
