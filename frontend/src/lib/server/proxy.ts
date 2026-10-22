import type { RequestEvent } from '@sveltejs/kit';
import { isUuid } from '#lib/ids.js';
import { fetchRemoteApiWithAuth, FetchError } from './fetchTyped';
import { getWindletApiBase, isMockMode, json } from './utils';

export const ACCOUNT_BOUND = Symbol('account-bound');

export interface ProxyRead<T> {
	path: (tenantId: string) => string;
	mock: (tenantId: string) => T | null;
	anonymous: T | typeof ACCOUNT_BOUND;
}

export async function proxyRead<T>(event: RequestEvent, read: ProxyRead<T>): Promise<Response> {
	const tenantId = event.params.tenantId;
	if (!isUuid(tenantId)) return json({ error: 'Not found.' }, 404);
	if (!event.locals.isAuthenticated) {
		return read.anonymous === ACCOUNT_BOUND ? json({ error: 'Sign in to see this.' }, 401) : json(read.anonymous);
	}
	if (tenantId !== event.locals.userId) return json({ error: 'This is not your account.' }, 403);
	if (isMockMode()) {
		const fixture = read.mock(tenantId);
		return fixture === null ? json({ error: 'Not found.' }, 404) : json(fixture);
	}
	const base = getWindletApiBase();
	if (!base) return json({ error: 'The Windlet API is not configured.' }, 503);
	try {
		const data = await fetchRemoteApiWithAuth<T>(event, event.fetch, `${base}${read.path(encodeURIComponent(tenantId))}`);
		return json(data);
	} catch (err) {
		const status = err instanceof FetchError ? err.status : 502;
		console.error(`[proxy] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		if (status === 401 || status === 403 || status === 404) return json({ error: 'Not found.' }, status);
		return json({ error: 'The Windlet API did not answer. Try again in a moment.' }, 502);
	}
}
