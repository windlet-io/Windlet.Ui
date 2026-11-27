import type { Menu, OwnModel } from './apiTypes';

export type CardNow = 'now' | 'queue' | 'not-offered';

export interface Room {
	offered: boolean;
	available_now: boolean;
}

export function cardNow(room: Room): CardNow {
	if (room.available_now) return 'now';
	return room.offered ? 'queue' : 'not-offered';
}

export function menuOf(data: Record<string, unknown>): Menu | null {
	const { cloud, currency } = data;
	if (typeof cloud !== 'string' || !(typeof currency === 'string' || currency === null)) return null;
	const menu: Menu = { cloud, currency };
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

const nullable = (v: unknown, type: 'string' | 'number') => v === null || v === undefined || typeof v === type;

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

export function ownRoom(model: Pick<OwnModel, 'devices' | 'devices_free'>): Room {
	return { offered: model.devices > 0, available_now: model.devices_free > 0 };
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
