import { describe, expect, it } from 'vitest';
import { formatBytes, formatCompute, formatDuration, formatMoney, formatPercent, formatPrice } from './format';

describe('currency formatting', () => {
	it('carries the currency on every figure', () => {
		expect(formatMoney(12.5, 'GBP')).toBe('£12.50');
		expect(formatMoney(3, 'EUR')).toBe('€3.00');
		expect(formatMoney(1234.567, 'USD')).toBe('US$1,234.57');
		expect(formatMoney(0.00076, 'GBP')).toBe('£0.0008');
		expect(formatMoney(0, 'GBP')).toBe('£0.00');
	});

	it('keeps the digits a price per second needs', () => {
		expect(formatPrice(0.00019, 'GBP')).toBe('£0.00019');
		expect(formatPrice(0.684, 'GBP')).toBe('£0.684');
		expect(formatPrice(2, 'GBP')).toBe('£2.00');
	});
});

describe('other figures', () => {
	it('formats durations, sizes, shares and compute', () => {
		expect(formatDuration(45)).toBe('45s');
		expect(formatDuration(125)).toBe('2m 05s');
		expect(formatDuration(3 * 3600 + 7 * 60)).toBe('3h 07m');
		expect(formatDuration(2 * 86400 + 5 * 3600)).toBe('2d 5h');
		expect(formatBytes(32 * 1024 ** 3)).toBe('32 GiB');
		expect(formatBytes(512 * 1024 ** 2)).toBe('512 MiB');
		expect(formatPercent(0.4567)).toBe('45.7%');
		expect(formatCompute({ api: 'cuda', version: '12.8' }, true)).toBe('CUDA 12.8+');
		expect(formatCompute({ api: 'cuda', version: '13.0' })).toBe('CUDA 13.0');
	});
});
