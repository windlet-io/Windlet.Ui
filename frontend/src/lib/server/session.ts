import { isDirectoryProvider, type DirectoryProvider } from '#lib/directory.js';
import { isAccountId } from '#lib/ids.js';

export const HANKO_COOKIE = 'hanko';
export const DIRECTORY_COOKIE = 'windlet-session';

export interface DirectorySession {
	accountId: string;
	userEmail: string;
	provider: DirectoryProvider;
}

type Cookies = { get(name: string): string | undefined };

export function readDirectorySession(token: string | undefined, now = Date.now()): DirectorySession | null {
	const body = token?.split('.')[1];
	if (!body) return null;
	try {
		const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
		if (claims.iss !== 'windlet-directory' || typeof claims.exp !== 'number' || claims.exp * 1000 <= now) return null;
		if (typeof claims.sub !== 'string' || !isAccountId(claims.sub) || !isDirectoryProvider(claims.directory_provider)) return null;
		return { accountId: claims.sub, userEmail: typeof claims.email === 'string' ? claims.email : '', provider: claims.directory_provider };
	} catch {
		return null;
	}
}

export function sessionToken(cookies: Cookies): string {
	const directory = cookies.get(DIRECTORY_COOKIE);
	return directory && readDirectorySession(directory) ? directory : (cookies.get(HANKO_COOKIE) ?? '');
}
