import { describe, expect, it } from 'vitest';
import { sumByCurrency } from '#lib/numbers.js';
import { mockBill, mockMenu, mockNodeDetail, mockOrders, mockOverview, mockWorkloads } from './mockData';

const NOW = Date.UTC(2026, 9, 22, 12);

describe('the mock fixtures', () => {
	it('total what the jobs say, in GBP', () => {
		const bill = mockBill(NOW);
		expect(bill.totals).toEqual(sumByCurrency(bill.jobs));
		expect(bill.totals.map((t) => t.currency)).toEqual(['GBP']);
		expect(bill.cap?.currency).toBe('GBP');
		expect(mockMenu().currency).toBe('GBP');
	});

	it('bill every order the account placed, once', () => {
		const orders = mockOrders(NOW).orders.map((o) => o.order).sort();
		expect(mockBill(NOW).jobs.map((j) => j.order).sort()).toEqual(orders);
	});

	it('list as workloads exactly the orders still live, and every order on the overview as get-orders does', () => {
		const live = mockOrders(NOW).orders.filter((o) => o.phase !== 'ended');
		expect(mockWorkloads(NOW).workloads).toEqual(live);
		expect(mockOverview(NOW).orders).toEqual(mockOrders(NOW).orders);
		expect(live.length).toBeGreaterThan(0);
	});

	it('never name the node or device an order ran on', () => {
		for (const o of mockOrders(NOW).orders) {
			expect(o).not.toHaveProperty('node');
			expect(o).not.toHaveProperty('device');
		}
	});

	it('show other accounts on the node only by an opaque holder id', () => {
		const detail = mockNodeDetail('node-a1', NOW);
		expect(detail?.workloads.length).toBeGreaterThan(0);
		for (const w of detail!.workloads) expect(w.holder).toMatch(/^c-[0-9a-f]{4}$/);
		expect(mockNodeDetail('other', NOW)).toBeNull();
	});

	it('carry no fee, gross or net anywhere', () => {
		const all = JSON.stringify([mockMenu(), mockOverview(NOW), mockBill(NOW), mockNodeDetail('node-a1', NOW)]);
		expect(all).not.toMatch(/fee|gross|net_/);
	});
});
