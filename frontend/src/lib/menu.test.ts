import { describe, expect, it } from 'vitest';
import type { Menu, OwnModel } from './apiTypes';
import { cardNow, menuBody, menuOf, orderableMenu, ownRoom, quotesPrices, whyNoRoom } from './menu';

const OWN: OwnModel = { model: 'NVIDIA RTX PRO 6000 Blackwell', memory_bytes: 96 * 1024 ** 3, compute: { api: 'cuda' }, disk_bytes: 107374182400, devices: 1, devices_free: 1 };

describe('the menu on the overview', () => {
	it('quotes a price only when the menu says orders are charged, and none while it is unknown', () => {
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', charged: false })?.charged).toBe(false);
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', charged: true })?.charged).toBe(true);
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', charged: 'no' })?.charged).toBeUndefined();
		expect(quotesPrices({ charged: true })).toBe(true);
		expect(quotesPrices({ charged: false })).toBe(false);
		expect(quotesPrices({})).toBe(false);
		expect(quotesPrices(null)).toBe(false);
	});

	it('lists the own cards, charged or not, and says so when there are none', () => {
		const menu: Menu = { cloud: 'windlet', currency: 'EUR' };
		expect(menuBody({ ...menu, charged: true }, 0, false)).toBe('empty');
		expect(menuBody({ ...menu, charged: true }, 1, false)).toBe('own');
		expect(menuBody({ ...menu, charged: false }, 1, false)).toBe('own');
		expect(menuBody({ ...menu, charged: false }, 0, false)).toBe('empty');
		expect(menuBody(menu, 0, false)).toBe('empty');
		expect(menuBody(null, 0, true)).toBe('unavailable');
		expect(menuBody(null, 0, false)).toBe('empty');
	});

	it("orders on the account's own cards alone, and counts the cards free now", () => {
		const own: OwnModel[] = [OWN, { ...OWN, model: 'NVIDIA H100 80GB HBM3', devices_free: 0 }];
		const menu: Menu = { cloud: 'windlet', currency: 'EUR', own_models: own, charged: true };
		expect(orderableMenu(menu)).toEqual({ menu, own, ownNow: 1 });
		expect(orderableMenu({ cloud: 'windlet', currency: null, own_models: [] })).toBeNull();
	});

	it("reads the account's own cards off the menu, and drops a list it cannot read whole", () => {
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', own_models: [OWN] })?.own_models).toEqual([OWN]);
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', own_models: [OWN, { ...OWN, devices: '1' }] })?.own_models).toBeUndefined();
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', own_models: null })?.own_models).toBeUndefined();
	});

	it('tells an own card free now from one whose cards are all busy and one with none up', () => {
		expect(cardNow(ownRoom(OWN))).toBe('now');
		expect(cardNow(ownRoom({ devices: 2, devices_free: 0 }))).toBe('queue');
		expect(cardNow(ownRoom({ devices: 0, devices_free: 0 }))).toBe('not-offered');
	});

	it('orders on nothing when the account has no card', () => {
		expect(orderableMenu(null)).toBeNull();
		expect(orderableMenu({ cloud: 'windlet', currency: null })).toBeNull();
		expect(orderableMenu({ cloud: 'windlet', currency: 'EUR', own_models: [] })).toBeNull();
	});
});

describe('the menu told on the stream', () => {
	it('reads the menu the stream tells, as get-menu answers it, with no size, offer or filter', () => {
		const menu: Menu = { cloud: 'windlet', currency: 'EUR', charged: false, own_models: [OWN] };
		expect(menuOf(menu as unknown as Record<string, unknown>)).toEqual(menu);
		expect(menuOf({ cloud: 'windlet', currency: 'EUR', sizes: [{ name: 'small' }] })).toEqual({ cloud: 'windlet', currency: 'EUR' });
	});

	it('refuses a menu it cannot show, so the card keeps what it had', () => {
		expect(menuOf({ currency: 'EUR' })).toBeNull();
		expect(menuOf({ cloud: 'windlet', currency: 3 })).toBeNull();
		expect(menuOf({ cloud: 'windlet' })).toBeNull();
	});
});

describe('why an order queues', () => {
	it('has words for every reason but a whole booking, which the order form leaves as a queue', () => {
		for (const reason of ['owner', 'disk', 'draining', 'contract', 'down']) expect(whyNoRoom([reason])).toBeTruthy();
		expect(whyNoRoom(['booked'])).toBeNull();
		expect(whyNoRoom([])).toBeNull();
		expect(whyNoRoom(undefined)).toBeNull();
	});
});
