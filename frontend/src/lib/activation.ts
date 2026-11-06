import { accountHref } from './navItems';
import type { SessionState, UserProfile } from './state/session.svelte';

export const USER_CODE_ALPHABET = 'CDFGHJKMNPQRTVWXY34679';
export const USER_CODE_LENGTH = 8;
const USER_CODE_PATTERN = new RegExp(`^[${USER_CODE_ALPHABET}]{${USER_CODE_LENGTH}}$`);
const REGISTRATION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LANDING_PATTERN = /^\/activate(\?code=[A-Z0-9]{4}-[A-Z0-9]{4})?$/;

export function normaliseUserCode(raw: string | null | undefined): string {
	const code = (raw ?? '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
	return USER_CODE_PATTERN.test(code) ? code : '';
}

export function formatUserCode(code: string): string {
	return code.length === USER_CODE_LENGTH ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

export function isRegistrationId(value: unknown): value is string {
	return typeof value === 'string' && REGISTRATION_ID_PATTERN.test(value);
}

const withCode = (path: string, code: string) => (code ? `${path}?code=${formatUserCode(code)}` : path);

export function landingHref(code: string): string {
	return withCode('/activate', code);
}

export function activationHref(accountId: string, code: string): string {
	return withCode(accountHref(accountId, 'activate'), code);
}

export function landingTarget(state: SessionState, user: UserProfile | null, code: string): string | null {
	return state === 'authenticated' && user?.accountId ? activationHref(user.accountId, code) : null;
}

export function signInDestination(returnTo: string): string {
	return LANDING_PATTERN.test(returnTo) ? returnTo : '/accounts';
}

export function collectedBy(told: { id: string; status: string; agent: string } | null, agentLabel: string, toldBefore: string | null): boolean {
	return told !== null && told.id !== toldBefore && told.status === 'claimed' && told.agent === agentLabel;
}

export function minutesLeft(expiresAt: string, now: number): number {
	const left = Date.parse(expiresAt) - now;
	return Number.isFinite(left) && left > 0 ? Math.ceil(left / 60_000) : 0;
}
