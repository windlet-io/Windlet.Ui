import type { Filter, Menu, Offer, OwnModel, Size } from './apiTypes';
import { perHour } from './numbers';

export type SizeNow = 'now' | 'queue' | 'not-offered';

export function sizeNow(size: Pick<Size, 'offered' | 'available_now'>): SizeNow {
	if (size.available_now) return 'now';
	return size.offered ? 'queue' : 'not-offered';
}

export function menuOf(data: Record<string, unknown>): Menu | null {
	const { cloud, currency, sizes, max_disk_bytes, extra_disk_price_per_gib_second } = data;
	if (typeof cloud !== 'string' || !(typeof currency === 'string' || currency === null) || !Array.isArray(sizes)) return null;
	if (!sizes.every(isSize)) return null;
	const menu: Menu = { cloud, currency, sizes };
	if (typeof data.charged === 'boolean') menu.charged = data.charged;
	if (typeof max_disk_bytes === 'number') menu.max_disk_bytes = max_disk_bytes;
	if (typeof extra_disk_price_per_gib_second === 'number') menu.extra_disk_price_per_gib_second = extra_disk_price_per_gib_second;
	if (Array.isArray(data.own_models) && data.own_models.every(isOwnModel)) menu.own_models = data.own_models;
	if (Array.isArray(data.offers) && data.offers.every(isOffer)) {
		menu.offers = data.offers;
		if (Array.isArray(data.filters) && data.filters.every(isFilter)) menu.filters = data.filters;
	}
	return menu;
}

export function quotesPrices(menu: Pick<Menu, 'charged'> | null | undefined): boolean {
	return menu?.charged === true;
}

export type MenuBody = 'priced' | 'own' | 'empty' | 'unavailable';

export function menuBody(menu: Menu | null, ownCount: number, unavailable: boolean): MenuBody {
	if (!menu) return unavailable ? 'unavailable' : 'empty';
	if (quotesPrices(menu) && (menu.sizes.length > 0 || !!menu.offers?.length)) return 'priced';
	return ownCount > 0 ? 'own' : 'empty';
}

export function downloadRate(size: Pick<Size, 'download_bytes_per_second'>, bytes: (n: number) => string): string {
	const rate = size.download_bytes_per_second;
	if (!rate) return 'unknown';
	return rate.low === rate.high ? `${bytes(rate.low)}/s` : `${bytes(rate.low)}–${bytes(rate.high)}/s`;
}

export interface ExtraDisk {
	most: number;
	perGibHour: number;
}

export function extraDisk(menu: Pick<Menu, 'max_disk_bytes' | 'extra_disk_price_per_gib_second'>): ExtraDisk | null {
	const most = menu.max_disk_bytes;
	const price = menu.extra_disk_price_per_gib_second;
	return most && most > 0 && price && price > 0 ? { most, perGibHour: perHour(price) } : null;
}

const optional = (v: unknown, type: 'string' | 'number') => v === undefined || typeof v === type;
const nullable = (v: unknown, type: 'string' | 'number') => v === null || optional(v, type);
const strings = (v: unknown) => Array.isArray(v) && v.every((r) => typeof r === 'string');

function isCompute(v: unknown): boolean {
	if (!v || typeof v !== 'object') return false;
	const c = v as Record<string, unknown>;
	return typeof c.api === 'string' && nullable(c.version, 'string');
}

function isRange(v: unknown): boolean {
	if (v === null) return true;
	if (!v || typeof v !== 'object') return false;
	const r = v as Record<string, unknown>;
	return typeof r.low === 'number' && typeof r.high === 'number';
}

function hasRoom(o: Record<string, unknown>): boolean {
	return (
		typeof o.offered === 'boolean' &&
		typeof o.available_now === 'boolean' &&
		nullable(o.free_share, 'number') &&
		strings(o.short_of) &&
		optional(o.devices, 'number') &&
		optional(o.devices_free, 'number')
	);
}

function hasFloors(o: Record<string, unknown>): boolean {
	return typeof o.id === 'string' && typeof o.memory_bytes === 'number' && isCompute(o.compute) && nullable(o.description, 'string') && nullable(o.host_memory_bytes, 'number') && nullable(o.disk_bytes, 'number');
}

function isOffer(v: unknown): v is Offer {
	if (!v || typeof v !== 'object') return false;
	const o = v as Record<string, unknown>;
	return hasFloors(o) && hasRoom(o) && typeof o.model === 'string' && typeof o.title === 'string' && typeof o.price_per_second === 'number' && typeof o.price_per_hour === 'number';
}

function isFilter(v: unknown): v is Filter {
	if (!v || typeof v !== 'object') return false;
	const f = v as Record<string, unknown>;
	return hasFloors(f) && hasRoom(f) && strings(f.offers) && isRange(f.price_per_second) && isRange(f.price_per_hour);
}

function isOwnModel(v: unknown): v is OwnModel {
	if (!v || typeof v !== 'object') return false;
	const m = v as Record<string, unknown>;
	return (
		typeof m.model === 'string' &&
		m.model.length > 0 &&
		typeof m.memory_bytes === 'number' &&
		isCompute(m.compute) &&
		(m.disk_bytes === null || typeof m.disk_bytes === 'number') &&
		typeof m.devices === 'number' &&
		typeof m.devices_free === 'number'
	);
}

export function ownRoom(model: Pick<OwnModel, 'devices' | 'devices_free'>): Pick<Size, 'offered' | 'available_now'> {
	return { offered: model.devices > 0, available_now: model.devices_free > 0 };
}

function isSize(v: unknown): v is Size {
	if (!v || typeof v !== 'object') return false;
	const s = v as Record<string, unknown>;
	const compute = s.compute as Record<string, unknown> | null | undefined;
	return (
		typeof s.name === 'string' &&
		typeof s.offered === 'boolean' &&
		typeof s.available_now === 'boolean' &&
		typeof s.price_per_second === 'number' &&
		typeof s.memory_bytes === 'number' &&
		typeof s.share === 'number' &&
		!!compute &&
		typeof compute.api === 'string' &&
		optional(s.description, 'string') &&
		optional(s.host_memory_bytes, 'number') &&
		optional(s.disk_bytes, 'number') &&
		(s.free_share === null || optional(s.free_share, 'number')) &&
		(s.short_of === undefined || (Array.isArray(s.short_of) && s.short_of.every((r) => typeof r === 'string'))) &&
		optional(s.devices, 'number') &&
		optional(s.devices_free, 'number')
	);
}

export interface OrderableMenu {
	menu: Menu & { currency: string };
	now: number;
	offersNow: number;
	ownNow: number;
}

export function orderableMenu(menu: Menu | null): OrderableMenu | null {
	if (!menu) return null;
	const own = menu.own_models ?? [];
	const priced = !!menu.currency && (menu.sizes.length > 0 || !!menu.offers?.length);
	if (!priced && own.length === 0) return null;
	const shown: Menu & { currency: string } = priced ? { ...menu, currency: menu.currency as string } : { ...menu, currency: '', sizes: [], offers: [], filters: [] };
	return {
		menu: shown,
		now: shown.sizes.filter((s) => sizeNow(s) === 'now').length,
		offersNow: (shown.offers ?? []).filter((o) => sizeNow(o) === 'now').length,
		ownNow: own.filter((m) => m.devices_free > 0).length
	};
}

const SHORT_OF: Record<string, string> = {
	booked: 'some booked',
	owner: "in its owner's use",
	disk: 'a node is short of disk',
	draining: 'a node is upgrading',
	contract: 'a node needs upgrading',
	down: 'no node is up'
};

export function allBooked(shortOf: string[] | undefined): boolean {
	return !!shortOf?.length && shortOf.every((r) => r === 'booked');
}

export function shortOfWord(reason: string): string | null {
	return SHORT_OF[reason] ?? null;
}

export function whyNoRoom(shortOf: string[] | undefined): string | null {
	if (!shortOf || allBooked(shortOf)) return null;
	return shortOf.flatMap((r) => SHORT_OF[r] ?? []).join(', ') || null;
}

export type BinTone = 'plenty' | 'filling' | 'queue' | 'not-offered';

export interface SizeBin {
	name: string;
	share: number;
	tone: BinTone;
	free?: number;
	devices?: number;
	short_of?: string[];
}

export function binOf(size: Size): SizeBin {
	const { name } = size;
	if (!size.offered || size.free_share == null) return { name, share: 0, tone: 'not-offered' };
	const share = Math.min(1, Math.max(0, size.free_share));
	const tone: BinTone = share > 0.5 ? 'plenty' : share > 0 ? 'filling' : 'queue';
	const why = tone === 'queue' && size.short_of?.length ? { short_of: size.short_of } : {};
	return size.devices === undefined || size.devices_free === undefined ? { name, share, tone, ...why } : { name, share, tone, free: size.devices_free, devices: size.devices, ...why };
}

export function queueLine(bin: Pick<SizeBin, 'devices' | 'short_of'>): string {
	const why = whyNoRoom(bin.short_of);
	if (bin.devices) return why ? `0 of ${bin.devices} free: ${why}, orders queue` : `0 of ${bin.devices} free, orders queue`;
	if (why) return `No room now: ${why}, orders queue`;
	return allBooked(bin.short_of) ? 'All booked, orders queue' : 'No room now, orders queue';
}

export function binsOf(menu: Menu): SizeBin[] | null {
	return menu.sizes.some((s) => s.free_share !== undefined) ? menu.sizes.map(binOf) : null;
}
