import { describe, expect, it } from 'vitest';
import type { Cash } from './apiTypes';
import { cashFactOf, cashNow } from './cash';

const read: Cash = { currency: 'EUR', balance: 8_160_000, available: 8_160_000, changed_at: '2026-11-02T10:00:00Z' };

describe('cashFactOf', () => {
	it.each(['CashGranted', 'CashBought', 'CashTakenBack', 'CashRestored'])('reads the balance a %s tells', (type) => {
		expect(cashFactOf(type, '2026-11-02T11:00:00Z', { balance: 5_000_000 })).toEqual({ balance: 5_000_000, at: '2026-11-02T11:00:00Z' });
	});

	it('leaves any other fact, and a cash fact with no balance', () => {
		expect(cashFactOf('JobStarted', '2026-11-02T11:00:00Z', { balance: 5_000_000 })).toBeNull();
		expect(cashFactOf('CashGranted', '2026-11-02T11:00:00Z', {})).toBeNull();
	});
});

describe('cashNow', () => {
	it('shows what is available, in the currency, from whole millionths', () => {
		expect(cashNow(read, null)).toEqual({ amount: 8.16, currency: 'EUR' });
	});

	it('takes the balance a newer fact tells, and leaves an older one to what was read', () => {
		expect(cashNow(read, { balance: 3_000_000, at: '2026-11-02T11:00:00Z' })?.amount).toBe(3);
		expect(cashNow(read, { balance: 3_000_000, at: '2026-11-02T09:00:00Z' })?.amount).toBe(8.16);
	});

	it('takes a fact on an account that never held any', () => {
		expect(cashNow({ ...read, available: 0, changed_at: null }, { balance: 1_000_000, at: '2026-11-02T11:00:00Z' })?.amount).toBe(1);
	});

	it('shows what is owed below zero', () => {
		expect(cashNow({ ...read, available: -2_500_000 }, null)?.amount).toBe(-2.5);
	});

	it('shows nothing before a read, or with no currency to name', () => {
		expect(cashNow(null, { balance: 1_000_000, at: '2026-11-02T11:00:00Z' })).toBeNull();
		expect(cashNow({ ...read, currency: '' }, null)).toBeNull();
	});
});
