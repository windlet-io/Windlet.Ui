import type { DirectoryProvider } from '#lib/directory.js';

export interface UserProfile {
	accountId: string;
	email: string;
	authenticated: boolean;
	signedInWith?: DirectoryProvider | null;
	ownSignIn?: boolean;
}

export type SessionState = 'pending' | 'anonymous' | 'authenticated';

export function sessionStateOf(user: UserProfile | null): SessionState {
	if (user === null) return 'pending';
	return user.authenticated ? 'authenticated' : 'anonymous';
}

export const ANONYMOUS: UserProfile = { accountId: '', email: '', authenticated: false };

class Session {
	user = $state<UserProfile | null>(null);
	expired = $state(false);
	mockMode = $state(false);
	state = $derived(sessionStateOf(this.user));
}

export const session = new Session();

let waiters: ((s: Exclude<SessionState, 'pending'>) => void)[] = [];

export function setUser(user: UserProfile | null): void {
	session.user = user;
	const state = sessionStateOf(user);
	if (state === 'pending') return;
	const ready = waiters;
	waiters = [];
	for (const w of ready) w(state);
}

export function whenSessionResolved(): Promise<Exclude<SessionState, 'pending'>> {
	const now = sessionStateOf(session.user);
	if (now !== 'pending') return Promise.resolve(now);
	return new Promise((resolve) => waiters.push(resolve));
}

export async function fetchCurrentUser(): Promise<UserProfile> {
	try {
		const res = await fetch('/accounts/currentUser', { credentials: 'include', cache: 'no-store' });
		if (!res.ok) return ANONYMOUS;
		const data = (await res.json()) as { isAuthenticated?: boolean; accountId?: string; userEmail?: string; signedInWith?: DirectoryProvider | null; ownSignIn?: boolean; mockMode?: boolean };
		session.mockMode = data.mockMode === true;
		if (data.isAuthenticated && data.accountId) {
			return { accountId: data.accountId, email: data.userEmail ?? '', authenticated: true, signedInWith: data.signedInWith ?? null, ownSignIn: data.ownSignIn };
		}
	} catch {
		return ANONYMOUS;
	}
	return ANONYMOUS;
}

export async function ensureUserLoaded(): Promise<void> {
	if (typeof window === 'undefined' || session.user !== null) return;
	const user = await fetchCurrentUser();
	if (session.user === null) setUser(user);
}

const PROBE_INTERVAL_MS = 60_000;
let probeTimer: ReturnType<typeof setInterval> | null = null;
let renewals: (() => void)[] = [];

function markExpired(expired: boolean): void {
	session.expired = expired;
	if (expired) return;
	const renewed = renewals;
	renewals = [];
	for (const r of renewed) r();
}

export function whenSessionRenewed(signal: AbortSignal): Promise<void> {
	if (!session.expired || signal.aborted) return Promise.resolve();
	return new Promise((resolve) => {
		const done = () => {
			renewals = renewals.filter((r) => r !== done);
			signal.removeEventListener('abort', done);
			resolve();
		};
		renewals.push(done);
		signal.addEventListener('abort', done, { once: true });
	});
}

export async function recheckSession(): Promise<void> {
	if (typeof document === 'undefined' || session.state !== 'authenticated') return;
	try {
		const res = await fetch('/accounts/currentUser', { credentials: 'include', cache: 'no-store' });
		if (!res.ok) return;
		const data = (await res.json().catch(() => null)) as { isAuthenticated?: unknown } | null;
		if (data && typeof data.isAuthenticated === 'boolean') markExpired(!data.isAuthenticated);
	} catch {
		return;
	}
}

export function startSessionProbe(): void {
	if (probeTimer) return;
	void recheckSession();
	probeTimer = setInterval(() => void recheckSession(), PROBE_INTERVAL_MS);
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') void recheckSession();
	});
}
