import { describe, expect, it } from 'vitest';
import { expiryBy, expiryLabel, isUntil, KEEP_CHOICES, untilOf } from './expiry';

const NOW = Date.parse('2026-12-03T10:00:00Z');
const DAY = 86_400_000;

describe('how long an item is kept (Windlet.Ui#248)', () => {
	it('turns a choice into the Until set-expiry takes: a moment so many days ahead, deleted or default', () => {
		expect(untilOf('30', NOW)).toBe('2027-01-02T10:00:00.000Z');
		expect(untilOf('365', NOW)).toBe('2027-12-03T10:00:00.000Z');
		expect(untilOf('deleted', NOW)).toBe('deleted');
		expect(untilOf('default', NOW)).toBe('default');
		expect(KEEP_CHOICES.map((c) => isUntil(untilOf(c.value, NOW), NOW))).toEqual(KEEP_CHOICES.map(() => true));
	});

	it('takes only a moment to come within 3650 days, deleted or default', () => {
		expect(isUntil(new Date(NOW + DAY).toISOString(), NOW)).toBe(true);
		expect(isUntil(new Date(NOW - 1000).toISOString(), NOW)).toBe(false);
		expect(isUntil(new Date(NOW + 3651 * DAY).toISOString(), NOW)).toBe(false);
		expect(isUntil('soon', NOW)).toBe(false);
		expect(isUntil('2027', NOW)).toBe(false);
		expect(isUntil(7, NOW)).toBe(false);
		expect(isUntil(undefined, NOW)).toBe(false);
	});

	it('says when it expires, or that it is kept until deleted, and whose value decides', () => {
		expect(expiryLabel(null)).toBe('Kept until deleted');
		expect(expiryLabel('2027-01-02T10:00:00Z')).toMatch(/^Expires .*2027/);
		expect(expiryBy('own')).toBe('Set for this item');
		expect(expiryBy('account')).toContain('storage.keep_days');
		expect(expiryBy('platform')).toContain('platform');
		expect(expiryBy(undefined)).toBe('');
	});
});
