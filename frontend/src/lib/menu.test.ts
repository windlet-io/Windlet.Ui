import { describe, expect, it } from 'vitest';
import type { Menu, OwnModel, Size } from './apiTypes';
import { menuBody, menuOf, orderableMenu, ownRoom, quotesPrices, sizeNow, whyNoRoom } from './menu';

const OWN: OwnModel = { model: 'NVIDIA RTX PRO 6000 Blackwell', memory_bytes: 96 * 1024 ** 3, compute: { api: 'cuda' }, disk_bytes: 107374182400, devices: 1, devices_free: 1 };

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
	it('quotes a price only when the menu says orders are charged, and none while it is unknown', () => {
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [], charged: false })?.charged).toBe(false);
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [], charged: true })?.charged).toBe(true);
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [], charged: 'no' })?.charged).toBeUndefined();
		expect(quotesPrices({ charged: true })).toBe(true);
		expect(quotesPrices({ charged: false })).toBe(false);
		expect(quotesPrices({})).toBe(false);
		expect(quotesPrices(null)).toBe(false);
	});

	it('lists the own cards, charged or not, and says so when there are none', () => {
		const sized: Menu = { cloud: 'windlet', currency: 'EUR', sizes: [size('small', true, true)] };
		expect(menuBody({ ...sized, charged: true }, 0, false)).toBe('empty');
		expect(menuBody({ ...sized, charged: true }, 1, false)).toBe('own');
		expect(menuBody({ ...sized, charged: false }, 1, false)).toBe('own');
		expect(menuBody({ ...sized, charged: false }, 0, false)).toBe('empty');
		expect(menuBody(sized, 0, false)).toBe('empty');
		expect(menuBody(null, 0, true)).toBe('unavailable');
		expect(menuBody(null, 0, false)).toBe('empty');
	});

	it('tells a size that runs now from one that queues and one no device holds', () => {
		expect(sizeNow(size('small', true, true))).toBe('now');
		expect(sizeNow(size('medium', true, false))).toBe('queue');
		expect(sizeNow(size('xlarge', false, false))).toBe('not-offered');
	});

	it("orders on the account's own cards alone, and counts the cards free now", () => {
		const own: OwnModel[] = [OWN, { ...OWN, model: 'NVIDIA H100 80GB HBM3', devices_free: 0 }];
		const menu: Menu = { cloud: 'windlet', currency: 'EUR', sizes: [size('small', true, true)], own_models: own, charged: true };
		expect(orderableMenu(menu)).toEqual({ menu, own, ownNow: 1 });
		expect(orderableMenu({ cloud: 'windlet', currency: null, sizes: [], own_models: [] })).toBeNull();
	});

	it("reads the account's own cards off the menu, and drops a list it cannot read whole", () => {
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [], own_models: [OWN] })?.own_models).toEqual([OWN]);
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [], own_models: [OWN, { ...OWN, devices: '1' }] })?.own_models).toBeUndefined();
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [], own_models: null })?.own_models).toBeUndefined();
	});

	it('tells an own card free now from one whose cards are all busy and one with none up', () => {
		expect(sizeNow(ownRoom(OWN))).toBe('now');
		expect(sizeNow(ownRoom({ devices: 2, devices_free: 0 }))).toBe('queue');
		expect(sizeNow(ownRoom({ devices: 0, devices_free: 0 }))).toBe('not-offered');
	});

	it('orders on nothing when the account has no card', () => {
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
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [{ ...size('small', true, true), disk_bytes: null }] })).toBeNull();
	});
});

describe('why an order queues', () => {
	it('has words for every reason but a whole booking, which the order form leaves as a queue', () => {
		for (const reason of ['owner', 'disk', 'draining', 'contract', 'down']) expect(whyNoRoom([reason])).toBeTruthy();
		expect(whyNoRoom(['booked'])).toBeNull();
		expect(whyNoRoom([])).toBeNull();
		expect(whyNoRoom(undefined)).toBeNull();
	});

	it('refuses reasons it cannot read', () => {
		const menu = { cloud: 'windlet', currency: 'EUR', sizes: [{ ...size('small', true, false), short_of: [1] }] };
		expect(menuOf(menu as unknown as Record<string, unknown>)).toBeNull();
	});
});
