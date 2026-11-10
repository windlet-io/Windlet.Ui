import { describe, expect, it } from 'vitest';
import type { Filter, Menu, Offer, OwnModel, Size } from './apiTypes';
import { binOf, binsOf, downloadRate, extraDisk, menuBody, menuOf, orderableMenu, ownRoom, queueLine, quotesPrices, sizeNow, whyNoRoom } from './menu';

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

	it('lists the priced menu only while charged, else the own cards, and says so when there are none', () => {
		const sized: Menu = { cloud: 'windlet', currency: 'EUR', sizes: [size('small', true, true)] };
		expect(menuBody({ ...sized, charged: true }, 0, false)).toBe('priced');
		expect(menuBody({ ...sized, charged: true }, 1, false)).toBe('priced');
		expect(menuBody({ ...sized, charged: false }, 1, false)).toBe('own');
		expect(menuBody({ ...sized, charged: false }, 0, false)).toBe('empty');
		expect(menuBody(sized, 0, false)).toBe('empty');
		expect(menuBody({ cloud: 'windlet', currency: 'EUR', sizes: [], charged: true }, 1, false)).toBe('own');
		expect(menuBody(null, 0, true)).toBe('unavailable');
		expect(menuBody(null, 0, false)).toBe('empty');
	});

	it('tells a size that runs now from one that queues and one no device holds', () => {
		expect(sizeNow(size('small', true, true))).toBe('now');
		expect(sizeNow(size('medium', true, false))).toBe('queue');
		expect(sizeNow(size('xlarge', false, false))).toBe('not-offered');
	});

	it('counts the sizes that run now', () => {
		const menu: Menu = { cloud: 'windlet', currency: 'EUR', sizes: [size('small', true, true), size('medium', true, false), size('xlarge', false, false)] };
		expect(orderableMenu(menu)).toEqual({ menu, now: 1, offersNow: 0, ownNow: 0 });
	});

	it("orders on the account's own cards with no price published, showing nothing priced, and counts the cards free now", () => {
		const own: OwnModel[] = [OWN, { ...OWN, model: 'NVIDIA H100 80GB HBM3', devices_free: 0 }];
		const menu: Menu = { cloud: 'windlet', currency: null, sizes: [size('small', true, true)], own_models: own };
		expect(orderableMenu(menu)).toEqual({ menu: { ...menu, currency: '', sizes: [], offers: [], filters: [] }, now: 0, offersNow: 0, ownNow: 1 });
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

	it('shows no menu when nothing is published, priced or served', () => {
		expect(orderableMenu(null)).toBeNull();
		expect(orderableMenu({ cloud: 'windlet', currency: null, sizes: [size('small', true, true)] })).toBeNull();
		expect(orderableMenu({ cloud: 'windlet', currency: 'EUR', sizes: [] })).toBeNull();
	});

	it('orders from the catalogue when the menu has offers and no size, and counts the offers that run now', () => {
		const menu: Menu = { cloud: 'windlet', currency: 'EUR', sizes: [], offers: [OFFER, { ...OFFER, id: 'rtx-3090', available_now: false }] };
		expect(orderableMenu(menu)).toEqual({ menu, now: 0, offersNow: 1, ownNow: 0 });
	});
});

const OFFER: Offer = {
	id: 'rtx-5090',
	model: 'RTX 5090',
	title: 'RTX 5090 · 32 GB · CUDA 12.8',
	description: null,
	memory_bytes: 32 * 1024 ** 3,
	compute: { api: 'cuda', version: '12.8' },
	host_memory_bytes: null,
	disk_bytes: 100 * 1024 ** 3,
	price_per_second: 0.00019,
	price_per_hour: 0.684,
	offered: true,
	available_now: true,
	free_share: 1,
	short_of: []
};

const FILTER: Filter = {
	id: 'cuda-32gb',
	description: null,
	memory_bytes: 32 * 1024 ** 3,
	compute: { api: 'cuda', version: null },
	offers: ['rtx-5090'],
	price_per_second: { low: 0.00019, high: 0.00019 },
	price_per_hour: { low: 0.684, high: 0.684 },
	offered: true,
	available_now: true,
	free_share: null,
	short_of: [],
	devices: 2,
	devices_free: 1
};

describe('the catalogue on the menu', () => {
	const sized = { cloud: 'windlet', currency: 'EUR', sizes: [size('small', true, false)] };

	it('keeps the offers and filters get-menu and the stream tell, as served', () => {
		const menu = { ...sized, offers: [OFFER], filters: [FILTER] };
		expect(menuOf(menu)).toEqual(menu);
	});

	it('still reads a menu with no catalogue, as an older one is', () => {
		expect(menuOf(sized)).toEqual(sized);
	});

	it('drops a catalogue list it cannot read whole and keeps the rest of the menu, the filters with the offers they name', () => {
		const { model: _model, ...noModel } = OFFER;
		expect(menuOf({ ...sized, offers: [OFFER, noModel], filters: [FILTER] })).toEqual(sized);
		expect(menuOf({ ...sized, offers: [OFFER], filters: [{ ...FILTER, offers: 'rtx-5090' }] })).toEqual({ ...sized, offers: [OFFER] });
		expect(menuOf({ ...sized, offers: [OFFER], filters: [{ ...FILTER, price_per_hour: { low: '0.68' } }] })).toEqual({ ...sized, offers: [OFFER] });
		expect(menuOf({ ...sized, offers: [{ ...OFFER, short_of: undefined }] })).toEqual(sized);
		expect(menuOf({ ...sized, offers: [{ ...OFFER, compute: { api: 'cuda', version: 12 } }] })).toEqual(sized);
		expect(menuOf({ ...sized, offers: 'rtx-5090' })).toEqual(sized);
	});

	it('reads a filter with no price, as one that accepts no offer is told', () => {
		const empty = { ...FILTER, offers: [], price_per_second: null, price_per_hour: null };
		expect(menuOf({ ...sized, offers: [OFFER], filters: [empty] })?.filters).toEqual([empty]);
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

	it('says a size\'s download rate as a range, one value when they agree, and unknown when none was measured', () => {
		const bytes = (n: number) => `${n} B`;
		expect(downloadRate({ download_bytes_per_second: { low: 3, high: 9, measured_since: 'x' } }, bytes)).toBe('3 B–9 B/s');
		expect(downloadRate({ download_bytes_per_second: { low: 4, high: 4, measured_since: 'x' } }, bytes)).toBe('4 B/s');
		expect(downloadRate({ download_bytes_per_second: null }, bytes)).toBe('unknown');
		expect(downloadRate({}, bytes)).toBe('unknown');
	});

	it('keeps the disk an order may buy past its size and what a GiB of it costs, and drops a value it cannot read', () => {
		const menu = { cloud: 'windlet', currency: 'EUR', sizes: [size('small', true, false)], max_disk_bytes: 500 * 1024 ** 3, extra_disk_price_per_gib_second: 0.0000001 };
		expect(menuOf(menu)).toEqual(menu);
		expect(menuOf({ ...menu, max_disk_bytes: null, extra_disk_price_per_gib_second: '0.1' })).toEqual({ cloud: 'windlet', currency: 'EUR', sizes: menu.sizes });
	});
});

describe('the disk past a size', () => {
	it('is told per GiB per hour, up to the most an order may have', () => {
		const told = extraDisk({ max_disk_bytes: 500 * 1024 ** 3, extra_disk_price_per_gib_second: 0.0000001 });
		expect(told?.most).toBe(500 * 1024 ** 3);
		expect(told?.perGibHour).toBeCloseTo(0.00036, 10);
	});

	it('is not told when the menu sells none', () => {
		expect(extraDisk({})).toBeNull();
		expect(extraDisk({ max_disk_bytes: null, extra_disk_price_per_gib_second: 0.0000001 })).toBeNull();
		expect(extraDisk({ max_disk_bytes: 500 * 1024 ** 3, extra_disk_price_per_gib_second: 0 })).toBeNull();
	});
});

describe('the bins beside the menu', () => {
	const room = (name: string, free_share: number | null, counts?: [number, number]): Size => ({
		...size(name, free_share !== null, (free_share ?? 0) > 0),
		free_share,
		...(counts ? { devices: counts[0], devices_free: counts[1] } : {})
	});

	it('fills a bin by the share free, green past half, amber below, empty when an order would queue', () => {
		expect(binOf(room('small', 1))).toEqual({ name: 'small', share: 1, tone: 'plenty' });
		expect(binOf(room('medium', 0.5))).toEqual({ name: 'medium', share: 0.5, tone: 'filling' });
		expect(binOf(room('large', 0))).toEqual({ name: 'large', share: 0, tone: 'queue' });
		expect(binOf(room('xlarge', null))).toEqual({ name: 'xlarge', share: 0, tone: 'not-offered' });
	});

	it('counts the devices only when the menu does, as it does for a signed-in account', () => {
		expect(binOf(room('small', 0.75, [4, 3]))).toEqual({ name: 'small', share: 0.75, tone: 'plenty', free: 3, devices: 4 });
		expect(binOf(room('small', 0.75))).not.toHaveProperty('devices');
	});

	it('says booked only when an order holds all of it, and why otherwise', () => {
		const short = (short_of: string[] | undefined, devices?: number) => queueLine({ short_of, ...(devices ? { devices } : {}) });
		expect(short(['booked'])).toBe('All booked, orders queue');
		expect(short(['booked'], 2)).toBe('0 of 2 free, orders queue');
		expect(short(['disk'])).toBe('No room now: a node is short of disk, orders queue');
		expect(short(['disk'], 1)).toBe('0 of 1 free: a node is short of disk, orders queue');
		expect(short(['owner'])).toBe("No room now: in its owner's use, orders queue");
		expect(short(['booked', 'disk'])).toBe('No room now: some booked, a node is short of disk, orders queue');
		expect(short(['draining'])).toBe('No room now: a node is upgrading, orders queue');
		expect(short(['contract'])).toBe('No room now: a node needs upgrading, orders queue');
		expect(short(['down'])).toBe('No room now: no node is up, orders queue');
		expect(short(undefined)).toBe('No room now, orders queue');
		expect(short(['a reason not known yet'])).toBe('No room now, orders queue');
	});

	it('has words for every reason but a whole booking, which the table and the order form leave as a queue', () => {
		for (const reason of ['owner', 'disk', 'draining', 'contract', 'down']) expect(whyNoRoom([reason])).toBeTruthy();
		expect(whyNoRoom(['booked'])).toBeNull();
		expect(whyNoRoom([])).toBeNull();
		expect(whyNoRoom(undefined)).toBeNull();
	});

	it('keeps the reasons only on a bin that would queue', () => {
		expect(binOf({ ...room('large', 0), short_of: ['disk'] })).toEqual({ name: 'large', share: 0, tone: 'queue', short_of: ['disk'] });
		expect(binOf({ ...room('small', 1), short_of: [] })).toEqual({ name: 'small', share: 1, tone: 'plenty' });
	});

	it('refuses reasons it cannot read', () => {
		const menu = { cloud: 'windlet', currency: 'EUR', sizes: [{ ...room('small', 0), short_of: [1] }] };
		expect(menuOf(menu as unknown as Record<string, unknown>)).toBeNull();
	});

	it('draws no bins from a menu that tells no room', () => {
		expect(binsOf({ cloud: 'windlet', currency: 'EUR', sizes: [size('small', true, true)] })).toBeNull();
		expect(binsOf({ cloud: 'windlet', currency: 'EUR', sizes: [room('small', 1), room('xlarge', null)] })?.map((b) => b.tone)).toEqual(['plenty', 'not-offered']);
	});

	it('reads the room the stream tells, and refuses counts it cannot show', () => {
		const menu: Menu = { cloud: 'windlet', currency: 'EUR', sizes: [room('small', 0.5, [2, 1]), room('xlarge', null)] };
		expect(menuOf(menu as unknown as Record<string, unknown>)).toEqual(menu);
		expect(menuOf({ ...menu, sizes: [{ ...room('small', 1), devices: '2' }] } as unknown as Record<string, unknown>)).toBeNull();
	});
});
