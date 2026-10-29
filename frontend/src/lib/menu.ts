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

const optional = (v: unknown, type: 'string' | 'number') => v === undefined || v === null || typeof v === type;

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
		optional(s.disk_bytes, 'number')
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
