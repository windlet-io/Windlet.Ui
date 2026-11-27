import type { Order } from './apiTypes';
import { liveSeconds } from './numbers';
import { cardOf, imageName, whyOf } from './orderRows';

export type OrderColumn = 'changed' | 'order' | 'what' | 'who' | 'card' | 'phase' | 'started' | 'running';

export interface OrderSort {
	column: OrderColumn;
	descending: boolean;
}

export const LAST_CHANGED_FIRST: OrderSort = { column: 'changed', descending: true };

const COLUMNS: readonly OrderColumn[] = ['changed', 'order', 'what', 'who', 'card', 'phase', 'started', 'running'];

type Row = Pick<Order, 'order' | 'image' | 'phase' | 'outcome' | 'queued_at' | 'started_at' | 'ended_at' | 'size' | 'asked' | 'receipt' | 'reason'>;

export function changedAt(o: Pick<Order, 'queued_at' | 'started_at' | 'ended_at'>): string {
	return o.ended_at ?? o.started_at ?? o.queued_at;
}

function phaseOf(o: Pick<Order, 'phase' | 'outcome'>): string {
	return o.phase === 'ended' ? `ended ${o.outcome ?? ''}`.trim() : o.phase;
}

function keyOf(o: Row, column: OrderColumn, who: (o: Row) => string, now: number): string | number | null {
	switch (column) {
		case 'changed':
			return changedAt(o);
		case 'order':
			return o.order;
		case 'what':
			return imageName(o.image)?.toLowerCase() ?? null;
		case 'who':
			return who(o).toLowerCase();
		case 'card':
			return cardOf(o).toLowerCase();
		case 'phase':
			return phaseOf(o);
		case 'started':
			return o.started_at ?? o.queued_at;
		case 'running':
			return o.started_at ? liveSeconds(o.started_at, o.ended_at, now) : null;
	}
}

export function sortOrders<T extends Row>(orders: T[], sort: OrderSort, who: (o: T) => string, now: number): T[] {
	const sign = sort.descending ? -1 : 1;
	const keyed = orders.map((o) => ({ o, key: keyOf(o, sort.column, who as (o: Row) => string, now), changed: changedAt(o) }));
	keyed.sort((a, b) => {
		if (a.key === null || b.key === null) return a.key === b.key ? b.changed.localeCompare(a.changed) : a.key === null ? 1 : -1;
		const by = typeof a.key === 'number' && typeof b.key === 'number' ? a.key - b.key : String(a.key).localeCompare(String(b.key));
		return by !== 0 ? sign * by : b.changed.localeCompare(a.changed);
	});
	return keyed.map((k) => k.o);
}

export function matchesSearch<T extends Row>(o: T, query: string, who: (o: T) => string): boolean {
	const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
	if (words.length === 0) return true;
	const text = [o.order, o.image ?? '', imageName(o.image) ?? '', who(o), cardOf(o), phaseOf(o), whyOf(o) ?? ''].join(' ').toLowerCase();
	return words.every((w) => text.includes(w));
}

export function ordersShown<T extends Row>(orders: T[], query: string, sort: OrderSort, who: (o: T) => string, now: number): T[] {
	return sortOrders(
		orders.filter((o) => matchesSearch(o, query, who)),
		sort,
		who,
		now
	);
}

export function nextSort(current: OrderSort, column: OrderColumn): OrderSort {
	if (current.column !== column) return { column, descending: column === 'started' || column === 'running' || column === 'changed' };
	return { column, descending: !current.descending };
}

export function sortOf(text: string | null): OrderSort {
	const [column, way] = (text ?? '').split(':');
	const known = COLUMNS.find((c) => c === column);
	return known && (way === 'asc' || way === 'desc') ? { column: known, descending: way === 'desc' } : LAST_CHANGED_FIRST;
}

export function sortText(sort: OrderSort): string {
	return `${sort.column}:${sort.descending ? 'desc' : 'asc'}`;
}
