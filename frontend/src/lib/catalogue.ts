import type { Filter, Menu, Offer, OwnModel, Size } from './apiTypes';
import { sizeNow, type SizeNow } from './menu';

export interface CatalogueGroup {
	filter: Filter | null;
	offers: Offer[];
	accepts: string[];
}

function tighter(a: Filter, b: Filter): boolean {
	if (a.memory_bytes !== b.memory_bytes) return a.memory_bytes > b.memory_bytes;
	return a.offers.length < b.offers.length;
}

export function catalogueOf(menu: Pick<Menu, 'offers' | 'filters'>): CatalogueGroup[] {
	const offers = menu.offers ?? [];
	const filters = [...(menu.filters ?? [])].sort((a, b) => a.memory_bytes - b.memory_bytes);
	const modelOf = new Map(offers.map((o) => [o.id, o.model]));
	const home = new Map<string, Filter>();
	for (const o of offers) {
		for (const f of filters) {
			if (!f.offers.includes(o.id)) continue;
			const held = home.get(o.id);
			if (!held || tighter(f, held)) home.set(o.id, f);
		}
	}
	const groups: CatalogueGroup[] = filters.map((f) => ({
		filter: f,
		offers: f.offers.flatMap((id) => offers.filter((o) => o.id === id && home.get(o.id) === f)),
		accepts: f.offers.map((id) => modelOf.get(id) ?? id)
	}));
	const rest = offers.filter((o) => !home.has(o.id));
	if (rest.length > 0) groups.push({ filter: null, offers: rest, accepts: [] });
	return groups;
}

export interface Room {
	now: SizeNow;
	count: string | null;
}

export function roomOf(x: Pick<Offer, 'offered' | 'available_now' | 'devices' | 'devices_free'>): Room {
	const now = sizeNow(x);
	return { now, count: x.devices !== undefined && x.devices_free !== undefined ? `${x.devices_free} of ${x.devices}` : null };
}

export type OrderPick = { kind: 'size'; id: string } | { kind: 'offer'; id: string } | { kind: 'filter'; id: string } | { kind: 'model'; id: string };

export type PickTarget = { kind: 'size'; size: Size } | { kind: 'offer'; offer: Offer } | { kind: 'filter'; filter: Filter; accepts: Offer[] } | { kind: 'model'; model: OwnModel };

export function targetOf(menu: Menu, pick: OrderPick): PickTarget | null {
	if (pick.kind === 'model') {
		const model = menu.own_models?.find((m) => m.model === pick.id);
		return model ? { kind: 'model', model } : null;
	}
	if (pick.kind === 'size') {
		const size = menu.sizes.find((s) => s.name === pick.id);
		return size ? { kind: 'size', size } : null;
	}
	if (pick.kind === 'offer') {
		const offer = menu.offers?.find((o) => o.id === pick.id);
		return offer ? { kind: 'offer', offer } : null;
	}
	const filter = menu.filters?.find((f) => f.id === pick.id);
	if (!filter) return null;
	return { kind: 'filter', filter, accepts: filter.offers.flatMap((id) => menu.offers?.filter((o) => o.id === id) ?? []) };
}

const KINDS = ['size', 'offer', 'filter', 'model'] as const;

export function pickToDrag(pick: OrderPick): string {
	return `${pick.kind}:${pick.id}`;
}

export function pickOfDrag(data: string | undefined): OrderPick | null {
	if (!data) return null;
	const at = data.indexOf(':');
	if (at < 0) return { kind: 'size', id: data };
	const kind = KINDS.find((k) => k === data.slice(0, at));
	const id = data.slice(at + 1);
	return kind && id ? { kind, id } : null;
}
