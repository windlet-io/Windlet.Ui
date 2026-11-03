export const ORDERS_PER_PAGE = 10;

export interface Paged<T> {
	items: T[];
	/** The page shown, always one there is: a list that shrank under it shows its last. */
	page: number;
	pages: number;
	/** Where the items shown start and end in the whole list, from 1. */
	first: number;
	last: number;
	total: number;
}

export function paged<T>(all: T[], page: number, size: number): Paged<T> {
	const pages = Math.max(1, Math.ceil(all.length / size));
	const at = Math.min(Math.max(1, page), pages);
	const items = all.slice((at - 1) * size, at * size);
	return { items, page: at, pages, first: items.length ? (at - 1) * size + 1 : 0, last: (at - 1) * size + items.length, total: all.length };
}
