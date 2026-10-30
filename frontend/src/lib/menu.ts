import type { Menu, Size } from './apiTypes';

export type SizeNow = 'now' | 'queue' | 'not-offered';

export function sizeNow(size: Pick<Size, 'offered' | 'available_now'>): SizeNow {
	if (size.available_now) return 'now';
	return size.offered ? 'queue' : 'not-offered';
}

export function menuOf(data: Record<string, unknown>): Menu | null {
	const { cloud, currency, sizes } = data;
	if (typeof cloud !== 'string' || !(typeof currency === 'string' || currency === null) || !Array.isArray(sizes)) return null;
	return sizes.every(isSize) ? { cloud, currency, sizes } : null;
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

export type BinTone = 'plenty' | 'filling' | 'queue' | 'not-offered';

export interface SizeBin {
	name: string;
	share: number;
	tone: BinTone;
	free?: number;
	devices?: number;
}

export function binOf(size: Size): SizeBin {
	const { name } = size;
	if (!size.offered || size.free_share == null) return { name, share: 0, tone: 'not-offered' };
	const share = Math.min(1, Math.max(0, size.free_share));
	const tone: BinTone = share > 0.5 ? 'plenty' : share > 0 ? 'filling' : 'queue';
	return size.devices === undefined || size.devices_free === undefined ? { name, share, tone } : { name, share, tone, free: size.devices_free, devices: size.devices };
}

export function binsOf(menu: Menu): SizeBin[] | null {
	return menu.sizes.some((s) => s.free_share !== undefined) ? menu.sizes.map(binOf) : null;
}
