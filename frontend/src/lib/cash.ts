import type { Cash } from './apiTypes';
import { OwnFetchError } from './fetchOwn';

const PER_MILLION = 1_000_000;

export interface CashFact {
	balance: number;
	at: string;
}

const CASH_FACTS = new Set(['CashGranted', 'CashBought', 'CashTakenBack', 'CashRestored']);

export interface HeldCash {
	accountId: string;
	read: Cash;
}

export function heldFor(held: HeldCash | null, accountId: string): Cash | null {
	return held?.accountId === accountId ? held.read : null;
}

export function heldAfterFailure(held: HeldCash | null, err: unknown): HeldCash | null {
	return err instanceof OwnFetchError && (err.status === 401 || err.status === 403) ? null : held;
}

export function cashFactOf(type: string, time: string, data: Record<string, unknown>): CashFact | null {
	return CASH_FACTS.has(type) && typeof data.balance === 'number' ? { balance: data.balance, at: time } : null;
}

export function cashNow(read: Cash | null, fact: CashFact | null): { amount: number; currency: string } | null {
	if (!read?.currency) return null;
	const told = fact !== null && (read.changed_at === null || Date.parse(fact.at) > Date.parse(read.changed_at));
	return { amount: (told ? fact.balance : read.available) / PER_MILLION, currency: read.currency };
}
