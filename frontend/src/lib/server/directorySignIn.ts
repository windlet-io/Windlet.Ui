import type { RequestEvent } from '@sveltejs/kit';
import { signInDestination } from '#lib/activation.js';
import { isDirectoryProvider, type DirectoryIntent, type DirectoryProvider } from '#lib/directory.js';
import { isAccountId } from '#lib/ids.js';
import { accountHref } from '#lib/navItems.js';
import { FetchError, fetchTyped, withSession } from './fetchTyped';
import { apiErrorText } from './proxy';
import { DIRECTORY_COOKIE } from './session';
import { getApiOrigin, isMockMode, json } from './utils';

export const ATTEMPT_COOKIE = 'windlet-signin';
export const REFUSED_COOKIE = 'windlet-signin-refused';
export const NOT_FINISHED = 'It stopped on the way to your company and back. Try again.';

const CALLBACK = '/signin/callback';
const REFUSED = '/signin/refused';
const TRY_AGAIN = 'The sign-in could not be finished. Try again in a moment.';
const INTENTS: DirectoryIntent[] = ['sign-in', 'link', 'connect'];
const OFFERED_MS = 60_000;
const OWN_PAGE = /^\/(activate|accounts)([/?]|$)/;

let offered: { at: number; origin: string; providers: DirectoryProvider[]; connected: DirectoryProvider[] } | null = null;

export function forgetOffered(): void {
	offered = null;
}

const doorOf = (origin: string) => `${origin}/api/best/auth/directory`;

async function post<T>(event: RequestEvent, path: string, body: unknown): Promise<T> {
	const headers = withSession(event, { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Forwarded-For': event.getClientAddress() });
	return fetchTyped<T>(event.fetch, `${doorOf(getApiOrigin())}/${path}`, { method: 'POST', headers, body: JSON.stringify(body) }, 30_000);
}

const wordsOf = (err: unknown) => (err instanceof FetchError && err.status >= 400 && err.status < 500 ? apiErrorText(err) : null) ?? TRY_AGAIN;

export async function readOffered(event: RequestEvent): Promise<Response> {
	const origin = getApiOrigin();
	if (isMockMode() || !origin) return json({ providers: [], connected: [] });
	if (!offered || offered.origin !== origin || Date.now() - offered.at > OFFERED_MS) {
		try {
			const read = await fetchTyped<{ providers?: unknown[]; connected?: unknown[] }>(event.fetch, doorOf(origin), { headers: { Accept: 'application/json' } });
			offered = { at: Date.now(), origin, providers: (read.providers ?? []).filter(isDirectoryProvider), connected: (read.connected ?? []).filter(isDirectoryProvider) };
		} catch (err) {
			console.error(`[signin] what is offered could not be read: ${err instanceof Error ? err.message : String(err)}`);
			if (offered?.origin !== origin) return json({ providers: [], connected: [] });
		}
	}
	return json({ providers: offered.providers, connected: offered.connected });
}

export async function startSignIn(event: RequestEvent): Promise<Response> {
	if (isMockMode() || !getApiOrigin()) return json({ error: 'Signing in needs the real platform.' }, 503);
	if (!(event.request.headers.get('content-type') ?? '').startsWith('application/json')) return json({ error: NOT_FINISHED }, 415);
	const body = (await event.request.json().catch(() => null)) as { provider?: unknown; intent?: unknown; workspace?: unknown; returnTo?: unknown } | null;
	const intent = INTENTS.find((i) => i === body?.intent);
	const workspace = isAccountId(body?.workspace) ? body.workspace : undefined;
	if (!isDirectoryProvider(body?.provider) || !intent || (intent === 'connect' && !workspace)) return json({ error: NOT_FINISHED }, 400);
	try {
		const started = await post<{ url: string; attempt: string; expires_in: number }>(event, 'start', { provider: body.provider, intent, workspace });
		const landing = typeof body.returnTo === 'string' ? signInDestination(body.returnTo) : '';
		const next = landing.startsWith('/activate') ? landing : intent === 'connect' && workspace ? accountHref(workspace, 'members') : '';
		event.cookies.set(ATTEMPT_COOKIE, JSON.stringify({ attempt: started.attempt, next }), { path: CALLBACK, httpOnly: true, sameSite: 'lax', maxAge: started.expires_in });
		return json({ url: started.url });
	} catch (err) {
		console.error(`[signin] start: ${err instanceof FetchError ? `HTTP ${err.status}` : 'the API could not be reached'}`);
		return json({ error: wordsOf(err) }, err instanceof FetchError && err.status >= 400 && err.status < 500 ? err.status : 502);
	}
}

const seeOther = (location: string) => new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

function refuse(event: RequestEvent, words: string): Response {
	event.cookies.set(REFUSED_COOKIE, words.slice(0, 400), { path: REFUSED, httpOnly: true, sameSite: 'lax', maxAge: 120 });
	return seeOther(REFUSED);
}

function attemptOf(kept: string | undefined): { attempt: string; next: string } | null {
	try {
		const read = JSON.parse(kept ?? '') as { attempt?: unknown; next?: unknown };
		return typeof read.attempt === 'string' ? { attempt: read.attempt, next: typeof read.next === 'string' && OWN_PAGE.test(read.next) ? read.next : '' } : null;
	} catch {
		return null;
	}
}

export async function finishSignIn(event: RequestEvent): Promise<Response> {
	const kept = attemptOf(event.cookies.get(ATTEMPT_COOKIE));
	event.cookies.delete(ATTEMPT_COOKIE, { path: CALLBACK });
	const code = event.url.searchParams.get('code');
	const state = event.url.searchParams.get('state');
	if (event.url.searchParams.get('error') === 'access_denied') return refuse(event, 'You cancelled the sign-in, or your company does not allow it: some companies have an administrator approve an app first.');
	if (!kept || !code || !state || isMockMode() || !getApiOrigin()) return refuse(event, NOT_FINISHED);
	try {
		const done = await post<{ access_token: string; expires_in: number; workspace_id: string }>(event, 'complete', { attempt: kept.attempt, state, code });
		event.cookies.set(DIRECTORY_COOKIE, done.access_token, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: done.expires_in });
		return seeOther(kept.next || accountHref(done.workspace_id));
	} catch (err) {
		console.error(`[signin] complete: ${err instanceof FetchError ? `HTTP ${err.status}` : 'the API could not be reached'}`);
		return refuse(event, wordsOf(err));
	}
}
