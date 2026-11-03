import type { Menu, Size } from './apiTypes';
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
	if (typeof max_disk_bytes === 'number') menu.max_disk_bytes = max_disk_bytes;
	if (typeof extra_disk_price_per_gib_second === 'number') menu.extra_disk_price_per_gib_second = extra_disk_price_per_gib_second;
	return menu;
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
}

export function orderableMenu(menu: Menu | null): OrderableMenu | null {
	if (!menu?.currency || menu.sizes.length === 0) return null;
	return { menu: { ...menu, currency: menu.currency }, now: menu.sizes.filter((s) => sizeNow(s) === 'now').length };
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
