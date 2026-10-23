import { describe, expect, it } from 'vitest';
import { sumByCurrency } from '#lib/numbers.js';
import { mockAccount, mockBill, mockMenu, mockNodeDetail, mockOrders, mockOverview, mockWorkloads } from './mockData';
import { MOCK_ACCOUNT_ID, MOCK_NODE } from '#lib/mockFixtures.js';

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

	it("show the account's own orders on its node as self and other accounts' only by an opaque 8-hex handle", () => {
		const detail = mockNodeDetail('node-a1', NOW);
		const own = detail!.workloads.filter((w) => w.holder === 'self');
		const others = detail!.workloads.filter((w) => w.holder !== 'self');
		expect(own.map((w) => w.order).sort()).toEqual(mockOrders(NOW).orders.map((o) => o.order).sort());
		expect(others.length).toBeGreaterThan(0);
		for (const w of others) expect(w.holder).toMatch(/^[0-9a-f]{8}$/);
		expect(detail!.workloads.map((w) => w.queued_at)).toEqual(detail!.workloads.map((w) => w.queued_at).sort().reverse());
		expect(mockNodeDetail('other', NOW)).toBeNull();
	});

	it('name the cloud on the menu and on each usage job, as the API serves them', () => {
		expect(mockMenu().cloud).toBe('windlet');
		for (const job of mockBill(NOW).jobs) expect(job).toMatchObject({ cloud: 'windlet', peer: null });
	});

	it("hold the account's one agent key and a key per node, told apart by kind", () => {
		const account = mockAccount(MOCK_ACCOUNT_ID, NOW);
		expect(account.keys.map((k) => [k.kind, k.node])).toEqual([
			['agent', undefined],
			['node', MOCK_NODE]
		]);
		expect(account).toHaveProperty('email');
	});

	it('carry no fee, gross or net anywhere', () => {
		const all = JSON.stringify([mockMenu(), mockOverview(NOW), mockBill(NOW), mockNodeDetail('node-a1', NOW)]);
		expect(all).not.toMatch(/fee|gross|net_/);
	});
});
