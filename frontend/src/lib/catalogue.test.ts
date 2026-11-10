import { describe, expect, it } from 'vitest';
import type { Filter, Menu, Offer } from './apiTypes';
import { catalogueOf, pickOfDrag, pickToDrag, roomOf, targetOf } from './catalogue';

const GB = 1024 ** 3;

const offer = (id: string, model: string, gib: number, price_per_second: number): Offer => ({
	id,
	model,
	title: `${model} · ${gib} GB · CUDA 12.8`,
	memory_bytes: gib * GB,
	compute: { api: 'cuda', version: '12.8' },
	price_per_second,
	price_per_hour: price_per_second * 3600,
	offered: true,
	available_now: true,
	short_of: []
});

const filter = (id: string, gib: number, offers: string[]): Filter => ({
	id,
	memory_bytes: gib * GB,
	compute: { api: 'cuda', version: null },
	offers,
	price_per_second: { low: 0.0001, high: 0.0006 },
	price_per_hour: { low: 0.36, high: 2.16 },
	offered: true,
	available_now: true,
	short_of: []
});

const OFFERS = [offer('a100-80gb', 'A100 80GB', 80, 0.0006), offer('rtx-5090', 'RTX 5090', 32, 0.00019), offer('rtx-3090', 'RTX 3090', 24, 0.00009), offer('rtx-4090', 'RTX 4090', 24, 0.00013)];
const FILTERS = [filter('cuda-80gb', 80, ['a100-80gb']), filter('cuda-24gb', 24, ['rtx-3090', 'rtx-4090', 'rtx-5090', 'a100-80gb']), filter('cuda-32gb', 32, ['rtx-5090', 'a100-80gb'])];

const ids = (offers: Offer[]) => offers.map((o) => o.id);

describe('the catalogue groups', () => {
	it('lists the filters by their memory floor, each offer once under the tightest filter that takes it, cheapest first', () => {
		const groups = catalogueOf({ offers: OFFERS, filters: FILTERS });
		expect(groups.map((g) => g.filter?.id)).toEqual(['cuda-24gb', 'cuda-32gb', 'cuda-80gb']);
		expect(groups.map((g) => ids(g.offers))).toEqual([['rtx-3090', 'rtx-4090'], ['rtx-5090'], ['a100-80gb']]);
	});

	it('names on each header every model its filter takes, those shown in the groups below included', () => {
		const [first, second] = catalogueOf({ offers: OFFERS, filters: FILTERS });
		expect(first?.accepts).toEqual(['RTX 3090', 'RTX 4090', 'RTX 5090', 'A100 80GB']);
		expect(second?.accepts).toEqual(['RTX 5090', 'A100 80GB']);
	});

	it('puts the offers no filter takes in a last group with no header, and keeps a filter whose offers all sit lower', () => {
		const rocm = offer('radeon-r9700', 'Radeon AI PRO R9700', 32, 0.00012);
		const groups = catalogueOf({ offers: [...OFFERS, rocm], filters: [filter('cuda-24gb', 24, ['rtx-3090', 'gone']), filter('cuda-16gb', 16, ['rtx-3090'])] });
		expect(groups.map((g) => g.filter?.id ?? null)).toEqual(['cuda-16gb', 'cuda-24gb', null]);
		expect(groups.map((g) => ids(g.offers))).toEqual([[], ['rtx-3090'], ['a100-80gb', 'rtx-5090', 'rtx-4090', 'radeon-r9700']]);
		expect(groups[1]?.accepts).toEqual(['RTX 3090', 'gone']);
	});

	it('gives two filters of one floor the offer of the one that takes fewer', () => {
		const groups = catalogueOf({ offers: OFFERS.slice(0, 2), filters: [filter('cuda-32gb', 32, ['rtx-5090', 'a100-80gb']), filter('cuda-32gb-only', 32, ['rtx-5090'])] });
		expect(groups.map((g) => [g.filter?.id, ids(g.offers)])).toEqual([
			['cuda-32gb', ['a100-80gb']],
			['cuda-32gb-only', ['rtx-5090']]
		]);
	});

	it('is the offers alone with no filters, and nothing with no catalogue', () => {
		expect(catalogueOf({ offers: OFFERS })).toEqual([{ filter: null, offers: OFFERS, accepts: [] }]);
		expect(catalogueOf({})).toEqual([]);
	});
});

describe('the room a row shows', () => {
	it('counts the free cards of those on offer when signed in, and says only whether it starts now otherwise', () => {
		expect(roomOf({ offered: true, available_now: true, devices: 3, devices_free: 2 })).toEqual({ now: 'now', count: '2 of 3' });
		expect(roomOf({ offered: true, available_now: false, devices: 3, devices_free: 0 })).toEqual({ now: 'queue', count: '0 of 3' });
		expect(roomOf({ offered: true, available_now: true })).toEqual({ now: 'now', count: null });
		expect(roomOf({ offered: false, available_now: false })).toEqual({ now: 'not-offered', count: null });
	});
});

describe('a pick', () => {
	const menu: Menu = { cloud: 'windlet', currency: 'GBP', sizes: [], offers: OFFERS, filters: FILTERS };

	it('finds what it names on the menu, a filter with the offers it takes, cheapest first', () => {
		expect(targetOf(menu, { kind: 'offer', id: 'rtx-5090' })).toEqual({ kind: 'offer', offer: OFFERS[1] });
		const target = targetOf(menu, { kind: 'filter', id: 'cuda-32gb' });
		expect(target?.kind === 'filter' && ids(target.accepts)).toEqual(['rtx-5090', 'a100-80gb']);
		expect(targetOf(menu, { kind: 'size', id: 'medium' })).toBeNull();
		expect(targetOf(menu, { kind: 'offer', id: 'gone' })).toBeNull();
		const own = { model: 'NVIDIA H100 80GB HBM3', memory_bytes: 80 * 1024 ** 3, compute: { api: 'cuda' }, disk_bytes: null, devices: 1, devices_free: 0 };
		expect(targetOf({ ...menu, own_models: [own] }, { kind: 'model', id: own.model })).toEqual({ kind: 'model', model: own });
		expect(targetOf(menu, { kind: 'model', id: own.model })).toBeNull();
		expect(pickOfDrag(pickToDrag({ kind: 'model', id: 'NVIDIA H100: 80GB' }))).toEqual({ kind: 'model', id: 'NVIDIA H100: 80GB' });
	});

	it('travels in a drag and back, a bare name being a size', () => {
		for (const pick of [{ kind: 'size', id: 'medium' }, { kind: 'offer', id: 'a100-80gb-3g.40gb' }, { kind: 'filter', id: 'cuda-24gb' }] as const) expect(pickOfDrag(pickToDrag(pick))).toEqual(pick);
		expect(pickOfDrag('medium')).toEqual({ kind: 'size', id: 'medium' });
		expect(pickOfDrag('node:x')).toBeNull();
		expect(pickOfDrag('offer:')).toBeNull();
		expect(pickOfDrag(undefined)).toBeNull();
	});
});
