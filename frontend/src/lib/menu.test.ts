import { describe, expect, it } from 'vitest';
import type { Menu, Size } from './apiTypes';
import { menuOf, orderableMenu, sizeNow } from './menu';

const size = (name: string, offered: boolean, available_now: boolean): Size => ({
	name,
	memory_bytes: 8589934592,
	compute: { api: 'cuda', version: '12' },
	share: 1,
	price_per_second: 0.00004,
	offered,
	available_now
});

describe('the menu on the overview', () => {
	it('tells a size that runs now from one that queues and one no device holds', () => {
		expect(sizeNow(size('small', true, true))).toBe('now');
		expect(sizeNow(size('medium', true, false))).toBe('queue');
		expect(sizeNow(size('xlarge', false, false))).toBe('not-offered');
	});

	it('counts the sizes that run now', () => {
		const menu: Menu = { cloud: 'windlet', currency: 'EUR', sizes: [size('small', true, true), size('medium', true, false), size('xlarge', false, false)] };
		expect(orderableMenu(menu)).toEqual({ menu, now: 1 });
	});

	it('shows no menu when nothing is published, priced or served', () => {
		expect(orderableMenu(null)).toBeNull();
		expect(orderableMenu({ cloud: 'windlet', currency: null, sizes: [size('small', true, true)] })).toBeNull();
		expect(orderableMenu({ cloud: 'windlet', currency: 'EUR', sizes: [] })).toBeNull();
	});
});

describe('the menu told on the stream', () => {
	it('reads the menu the stream tells, as get-menu answers it', () => {
		const menu: Menu = { cloud: 'windlet', currency: 'EUR', sizes: [size('small', true, false)] };
		expect(menuOf(menu as unknown as Record<string, unknown>)).toEqual(menu);
	});

	it('refuses a menu it cannot show, so the card keeps what it had', () => {
		expect(menuOf({ cloud: 'windlet', currency: 'EUR' })).toBeNull();
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [{ name: 'small' }] })).toBeNull();
		const { compute: _compute, ...noCompute } = size('small', true, true);
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [noCompute] })).toBeNull();
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [{ ...size('small', true, true), share: '1' }] })).toBeNull();
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [{ ...size('small', true, true), disk_bytes: '20 GB' }] })).toBeNull();
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [{ ...size('small', true, true), disk_bytes: null, description: null }] })).not.toBeNull();
	});
});
