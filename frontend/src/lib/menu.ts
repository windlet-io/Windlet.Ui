import type { Menu, Size } from './apiTypes';

export type SizeNow = 'now' | 'queue' | 'not-offered';

export function sizeNow(size: Pick<Size, 'offered' | 'available_now'>): SizeNow {
	if (size.available_now) return 'now';
	return size.offered ? 'queue' : 'not-offered';
}

export interface OrderableMenu {
	menu: Menu & { currency: string };
	now: number;
}

export function orderableMenu(menu: Menu | null): OrderableMenu | null {
	if (!menu?.currency || menu.sizes.length === 0) return null;
	return { menu: { ...menu, currency: menu.currency }, now: menu.sizes.filter((s) => sizeNow(s) === 'now').length };
}
