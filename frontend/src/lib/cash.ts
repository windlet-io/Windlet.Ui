import type { Cash } from './apiTypes';

const PER_MILLION = 1_000_000;

export interface CashFact {
	balance: number;
	at: string;
}

const CASH_FACTS = new Set(['CashGranted', 'CashBought', 'CashTakenBack', 'CashRestored']);

export function cashFactOf(type: string, time: string, data: Record<string, unknown>): CashFact | null {
	return CASH_FACTS.has(type) && typeof data.balance === 'number' ? { balance: data.balance, at: time } : null;
}

export function cashNow(read: Cash | null, fact: CashFact | null): { amount: number; currency: string } | null {
	if (!read?.currency) return null;
	const told = fact !== null && (read.changed_at === null || Date.parse(fact.at) > Date.parse(read.changed_at));
	return { amount: (told ? fact.balance : read.available) / PER_MILLION, currency: read.currency };
}
