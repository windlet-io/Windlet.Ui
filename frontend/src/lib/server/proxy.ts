import type { RequestEvent } from '@sveltejs/kit';
import { isDirectoryProvider, type DirectoryProvider } from '#lib/directory.js';
import { isAccountId } from '#lib/ids.js';
import { fetchRemoteApiWithAuth, fetchTyped, FetchError } from './fetchTyped';
import { accountSurface, type QueryParams } from './surface';
import { getApiOrigin, isMockMode, json } from './utils';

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
	const signInWith = status === 403 ? signInWithOf(err as FetchError) : null;
	if (signInWith) return json({ error: apiErrorText(err as FetchError) ?? 'Sign in with your company account to open this workspace.', signInWith }, 403);
	if (status === 403 || status === 404) return json({ error: 'Not found.' }, status);
	if (status >= 400 && status < 500) return json({ error: apiErrorText(err as FetchError) ?? 'The Windlet API refused this request.' }, status);
	return json({ error: 'The Windlet API did not answer. Try again in a moment.' }, 502);
}

export function signInWithOf(err: FetchError): DirectoryProvider | null {
	try {
		const parsed = JSON.parse(err.body) as { error?: { details?: { sign_in_with?: unknown } | null } | null };
		const provider = parsed.error?.details?.sign_in_with;
		return isDirectoryProvider(provider) ? provider : null;
	} catch {
		return null;
	}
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
