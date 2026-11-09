import type { RequestEvent } from '@sveltejs/kit';
import type { Menu } from '#lib/apiTypes.js';
import { isAccountId } from '#lib/ids.js';
import type { PublicMenuUrls } from '#lib/state/publicMenu.js';
import { fetchRemoteApiWithAuth, fetchTyped, FetchError } from './fetchTyped';
import { mockMenu } from './mockData';
import { accountSurface, publicSurface, type QueryParams } from './surface';
import { getApiOrigin, getPublicOrigin, isMockMode, json } from './utils';

export const ACCOUNT_BOUND = Symbol('account-bound');

export type RunQuery = <R>(name: string, params?: QueryParams) => Promise<R>;

interface Fallbacks<T> {
	mock: (accountId: string) => T | null;
	anonymous: T | typeof ACCOUNT_BOUND;
}

export interface ProxyQueries<T> extends Fallbacks<T> {
	read: (run: RunQuery) => Promise<T>;
	timeoutMs?: number;
}

export interface ProxyRead<T> extends Fallbacks<T> {
	query: string;
	params?: QueryParams;
	timeoutMs?: number;
}

export function routeAccount(event: RequestEvent): string {
	return event.params.accountId ?? event.locals.accountId;
}

export function refuseNotOwnAccount(event: RequestEvent): Response | null {
	const refused = refuseAccount(event);
	if (refused || !event.locals.isAuthenticated) return refused;
	return event.params.accountId === event.locals.accountId ? null : json({ error: 'This is not your account.' }, 403);
}

export function refuseAccount(event: RequestEvent): Response | null {
	const accountId = event.params.accountId;
	if (!isAccountId(accountId)) return json({ error: 'Not found.' }, 404);
	if (!event.locals.isAuthenticated) return null;
	if (isMockMode() && accountId !== event.locals.accountId) return json({ error: 'This is not your account.' }, 403);
	return null;
}

export async function proxyQueries<T>(event: RequestEvent, read: ProxyQueries<T>): Promise<Response> {
	const refused = refuseAccount(event);
	if (refused) return refused;
	const accountId = routeAccount(event);
	if (!event.locals.isAuthenticated) {
		return read.anonymous === ACCOUNT_BOUND ? json({ error: 'Sign in to see this.' }, 401) : json(read.anonymous);
	}
	if (isMockMode()) {
		const fixture = read.mock(accountId);
		return fixture === null ? json({ error: 'Not found.' }, 404) : json(fixture);
	}
	const origin = getApiOrigin();
	if (!origin) return json({ error: 'The Windlet API is not configured.' }, 503);
	try {
		const surface = await accountSurface(event.fetch, origin, accountId);
		const data = await read.read(<R>(name: string, params?: QueryParams) => fetchRemoteApiWithAuth<R>(event, event.fetch, surface.query(name, params), {}, read.timeoutMs));
		return json(data);
	} catch (err) {
		console.error(`[proxy] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		return refusalOf(err);
	}
}

export function proxyRead<T>(event: RequestEvent, read: ProxyRead<T>): Promise<Response> {
	return proxyQueries<T>(event, { read: (run) => run<T>(read.query, read.params), mock: read.mock, anonymous: read.anonymous, timeoutMs: read.timeoutMs });
}

export function refusalOf(err: unknown): Response {
	const status = err instanceof FetchError ? err.status : 502;
	if (status === 401) return json({ error: 'Sign in to see this.' }, 401);
	if (status === 403 || status === 404) return json({ error: 'Not found.' }, status);
	if (status >= 400 && status < 500) return json({ error: apiErrorText(err as FetchError) ?? 'The Windlet API refused this request.' }, status);
	return json({ error: 'The Windlet API did not answer. Try again in a moment.' }, 502);
}

export function apiErrorText(err: FetchError): string | null {
	const body = err.body.trim();
	if (!body) return null;
	try {
		const parsed = JSON.parse(body) as { error?: { message?: unknown } | null };
		const message = parsed.error && typeof parsed.error === 'object' ? parsed.error.message : null;
		return typeof message === 'string' && message ? message.slice(0, 300) : null;
	} catch {
		return null;
	}
}

export interface MenuRead {
	menu: Menu | null;
	unavailable: boolean;
}

export function readMenuWithin(fetchFn: typeof fetch, ms: number): Promise<MenuRead> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<MenuRead>((resolve) => {
		timer = setTimeout(() => resolve({ menu: null, unavailable: true }), ms);
	});
	return Promise.race([readMenu(fetchFn), late]).finally(() => clearTimeout(timer));
}

export async function publicMenuUrls(fetchFn: typeof fetch): Promise<PublicMenuUrls | null> {
	const publicOrigin = getPublicOrigin();
	if (isMockMode() || !publicOrigin) return null;
	const origin = getApiOrigin();
	if (!origin) return null;
	try {
		const surface = await publicSurface(fetchFn, origin);
		if (!surface.events) return null;
		const onEndpoint = (at: string) => {
			const url = new URL(at);
			return new URL(`${url.pathname}${url.search}`, publicOrigin).href;
		};
		return { stream: onEndpoint(surface.events), menu: onEndpoint(surface.query('get-menu')) };
	} catch (err) {
		console.error(`[proxy] the public stream: ${err instanceof Error ? err.message : String(err)}`);
		return null;
	}
}

export async function readMenu(fetchFn: typeof fetch): Promise<MenuRead> {
	if (isMockMode()) return { menu: mockMenu(), unavailable: false };
	const origin = getApiOrigin();
	if (!origin) return { menu: null, unavailable: false };
	try {
		const surface = await publicSurface(fetchFn, origin);
		return { menu: await fetchTyped<Menu>(fetchFn, surface.query('get-menu'), { headers: { Accept: 'application/json' } }), unavailable: false };
	} catch (err) {
		console.error(`[proxy] get-menu: ${err instanceof Error ? err.message : String(err)}`);
		return { menu: null, unavailable: true };
	}
}
