import type { Expiry } from './apiTypes';
import { formatDate } from './format';

export const KEEP_CHOICES = [
	{ value: '30', label: 'Keep 30 days from now' },
	{ value: '90', label: 'Keep 90 days from now' },
	{ value: '365', label: 'Keep a year from now' },
	{ value: 'deleted', label: 'Keep until deleted' },
	{ value: 'default', label: "Use the account's setting" }
] as const;

export type KeepChoice = (typeof KEEP_CHOICES)[number]['value'];

const DAY = 86_400_000;
const UNTIL_MAX = 40;
const DAYS_MOST = 3650;

export function untilOf(choice: KeepChoice, now = Date.now()): string {
	return choice === 'deleted' || choice === 'default' ? choice : new Date(now + Number(choice) * DAY).toISOString();
}

export function isUntil(until: unknown, now = Date.now()): until is string {
	if (until === 'deleted' || until === 'default') return true;
	if (typeof until !== 'string' || until.length > UNTIL_MAX || !/^\d{4}-\d{2}-\d{2}T/.test(until)) return false;
	const at = Date.parse(until);
	return Number.isFinite(at) && at > now && at <= now + DAYS_MOST * DAY;
}

export function expiryLabel(expiresAt: string | null): string {
	return expiresAt === null ? 'Kept until deleted' : `Expires ${formatDate(expiresAt)}`;
}

export function expiryBy(expiry: Expiry | undefined): string {
	switch (expiry) {
		case 'own':
			return 'Set for this item';
		case 'account':
			return "The account's storage.keep_days";
		case 'platform':
			return "The platform's storage.keep_days";
		default:
			return '';
	}
}
