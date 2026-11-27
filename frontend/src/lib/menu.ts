import type { Menu, OwnModel, Size } from './apiTypes';

export type SizeNow = 'now' | 'queue' | 'not-offered';

export function sizeNow(size: Pick<Size, 'offered' | 'available_now'>): SizeNow {
	if (size.available_now) return 'now';
	return size.offered ? 'queue' : 'not-offered';
}

export function menuOf(data: Record<string, unknown>): Menu | null {
	const { cloud, currency, sizes } = data;
	if (typeof cloud !== 'string' || !(typeof currency === 'string' || currency === null) || !Array.isArray(sizes)) return null;
	if (!sizes.every(isSize)) return null;
	const menu: Menu = { cloud, currency, sizes };
	if (typeof data.charged === 'boolean') menu.charged = data.charged;
	if (Array.isArray(data.own_models) && data.own_models.every(isOwnModel)) menu.own_models = data.own_models;
	return menu;
}

export function quotesPrices(menu: Pick<Menu, 'charged'> | null | undefined): boolean {
	return menu?.charged === true;
}

export type MenuBody = 'own' | 'empty' | 'unavailable';

export function menuBody(menu: Menu | null, ownCount: number, unavailable: boolean): MenuBody {
	if (!menu) return unavailable ? 'unavailable' : 'empty';
	return ownCount > 0 ? 'own' : 'empty';
}

const optional = (v: unknown, type: 'string' | 'number') => v === undefined || typeof v === type;
const nullable = (v: unknown, type: 'string' | 'number') => v === null || optional(v, type);
const strings = (v: unknown) => Array.isArray(v) && v.every((r) => typeof r === 'string');

function isCompute(v: unknown): boolean {
	if (!v || typeof v !== 'object') return false;
	const c = v as Record<string, unknown>;
	return typeof c.api === 'string' && nullable(c.version, 'string');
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
	menu: Menu;
	own: OwnModel[];
	ownNow: number;
}

export function orderableMenu(menu: Menu | null): OrderableMenu | null {
	const own = menu?.own_models ?? [];
	if (!menu || own.length === 0) return null;
	return { menu, own, ownNow: own.filter((m) => m.devices_free > 0).length };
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
