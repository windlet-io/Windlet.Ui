import { describe, expect, it } from 'vitest';
import { paged } from './paging.js';

const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('paged', () => {
	it('shows the size asked for, from the start, with nothing before it', () => {
		const p = paged(numbers(23), 1, 10);
		expect(p.items).toEqual(numbers(10));
		expect(p).toMatchObject({ page: 1, pages: 3, previous: null, next: 2, first: 1, last: 10, total: 23 });
	});

	it('has a page either side in the middle', () => {
		expect(paged(numbers(23), 2, 10)).toMatchObject({ previous: 1, next: 3, first: 11, last: 20 });
	});

	it('shows what is left on the last page, with nothing after it', () => {
		const p = paged(numbers(23), 3, 10);
		expect(p.items).toEqual([21, 22, 23]);
		expect(p).toMatchObject({ page: 3, pages: 3, previous: 2, next: null, first: 21, last: 23 });
	});

	it('is one page when the list fits, exactly or under', () => {
		expect(paged(numbers(10), 1, 10).pages).toBe(1);
		expect(paged(numbers(3), 1, 10).pages).toBe(1);
		expect(paged(numbers(11), 1, 10).pages).toBe(2);
	});

	it('shows the last page there is when the list shrank under the one asked for', () => {
		const p = paged(numbers(12), 5, 10);
		expect(p.page).toBe(2);
		expect(p.items).toEqual([11, 12]);
	});

	it('holds nothing for an empty list', () => {
		expect(paged([], 1, 10)).toEqual({ items: [], page: 1, pages: 1, previous: null, next: null, first: 0, last: 0, total: 0 });
	});
});
