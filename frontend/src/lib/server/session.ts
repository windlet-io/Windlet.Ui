import { isDirectoryProvider, type DirectoryProvider } from '#lib/directory.js';
import { isAccountId } from '#lib/ids.js';
import { FetchError, fetchTyped } from './fetchTyped';
import { getApiOrigin } from './utils';

export const HANKO_COOKIE = 'hanko';
export const DIRECTORY_COOKIE = 'windlet-session';

export interface DirectorySession {
	accountId: string;
	userEmail: string;
	provider: DirectoryProvider;
}

export async function resolveDirectory(fetchFn: typeof fetch, token: string, ended: () => void): Promise<DirectorySession | null> {
	const origin = getApiOrigin();
	if (!origin) return null;
	try {
		const held = await fetchTyped<{ account_id?: unknown; email?: unknown; provider?: unknown }>(
			fetchFn,
			`${origin}/api/best/auth/directory/session`,
			{ headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
			5000
		);
		if (!isAccountId(held.account_id) || !isDirectoryProvider(held.provider)) return null;
		return { accountId: held.account_id, userEmail: typeof held.email === 'string' ? held.email : '', provider: held.provider };
	} catch (err) {
		if (err instanceof FetchError && err.status === 401) ended();
		else console.error('[hooks] a company sign-in could not be checked:', err instanceof Error ? err.message : err);
		return null;
	}
}
