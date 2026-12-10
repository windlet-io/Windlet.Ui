import { describe, expect, it } from 'vitest';
import { sumByCurrency } from '#lib/numbers.js';
import { forgetMockState, MOCK_TRAINED_ORDER, mockAccount, mockAccountModelResults, mockAccountModels, mockNameModel, mockTagModel, mockBill, mockCompleteUpload, mockDeleteObject, mockForgetOutput, mockJobLogs, mockJobStats, mockMenu, mockNodeDetail, mockObjectUrl, mockOrderResults, mockOrders, mockOverview, mockPlaceOrder, mockPlayground, mockReceiveUpload, mockRequestUpload, mockSetOrderResults, mockStopJob, mockStorage, mockTemplates } from './mockData';
import { argsWith, defaultsOf, playable, valueFault } from '#lib/playground.js';
import { outputKeyOf, resumeArgsOf, runsFor } from '#lib/resume.js';
import { MOCK_ACCOUNT_ID, MOCK_NODE, MOCK_RETIRED_NODE } from '#lib/mockFixtures.js';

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

	it('put every order on the overview as get-orders does, live and ended', () => {
		const orders = mockOverview(NOW).orders;
		expect(orders).toEqual(mockOrders(NOW).orders);
		expect(orders.some((o) => o.phase !== 'ended')).toBe(true);
		expect(orders.some((o) => o.phase === 'ended')).toBe(true);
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
		for (const w of others) {
			expect(w.holder).toMatch(/^[0-9a-f]{8}$/);
			expect(w.image).toBeNull();
			expect(w.output_state).toBeNull();
		}
		expect(detail!.workloads.map((w) => w.queued_at)).toEqual(detail!.workloads.map((w) => w.queued_at).sort().reverse());
		expect(mockNodeDetail('other', NOW)).toBeNull();
		expect(mockNodeDetail(MOCK_RETIRED_NODE, NOW)).toMatchObject({ node: { name: MOCK_RETIRED_NODE, state: 'lost', status: 'retired', devices: [] }, workloads: [] });
	});

	it('name the cloud on the menu and on each usage job, as the API serves them', () => {
		expect(mockMenu().cloud).toBe('windlet');
		for (const job of mockBill(NOW).jobs) expect(job).toMatchObject({ cloud: 'windlet', peer: null });
	});

	it("hold the account's agent key and a key per node, told apart by kind", () => {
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

	it("serve each own order's stats with its bill's seconds and cost, and none of another account's", () => {
		const bill = mockBill(NOW);
		for (const o of mockOrders(NOW).orders) {
			const stats = mockJobStats(o.order, NOW);
			const job = bill.jobs.find((j) => j.order === o.order);
			expect(stats?.order).toEqual(o);
			expect(stats?.billed_seconds).toBe(job?.seconds);
			expect(stats?.cost).toBe(job?.cost);
			expect(stats?.series.length).toBeLessThanOrEqual(120);
			expect(stats?.readings_kept).toBeGreaterThan(0);
		}
		expect(mockJobStats('o-0001', NOW)).toBeNull();
	});

	it("page an order's logs by seq as get-job-logs does, a live one growing, only an ended one complete and only on its last page, kept from its start", () => {
		const first = mockJobLogs('o-0901', { after: -1, fromEnd: false, limit: 500 }, NOW);
		expect(first?.lines.map((l) => l.seq).slice(0, 3)).toEqual([0, 1, 2]);
		expect(first?.lines).toHaveLength(500);
		expect(first?.next).toBe(499);
		expect(first?.complete).toBe(false);
		expect(mockJobLogs('o-0901', { after: 999, fromEnd: false, limit: 500 }, NOW)?.complete).toBe(true);
		expect(first?.kept_until).not.toBeNull();
		expect(mockJobLogs('o-0904', { after: -1, fromEnd: true, limit: 10 }, NOW)?.kept_until).not.toBeNull();
		const tail = mockJobLogs('o-0901', { after: -1, fromEnd: true, limit: 10 }, NOW);
		expect(tail?.complete).toBe(true);
		expect(tail?.lines.at(-1)?.text).toBe('done\n');
		const live = mockJobLogs('o-0904', { after: -1, fromEnd: true, limit: 2000 }, NOW);
		const later = mockJobLogs('o-0904', { after: live?.next ?? -1, fromEnd: false, limit: 500 }, NOW + 10_000);
		expect(live?.complete).toBe(false);
		expect(later?.lines.length).toBeGreaterThan(0);
		expect(later?.lines[0]?.seq).toBe((live?.next ?? 0) + 1);
		expect(mockJobLogs('o-0001', { after: -1, fromEnd: false, limit: 10 }, NOW)).toBeNull();
	});
});

describe('what an ended order was billed', () => {
	it('is served as the API serves it: a run its node lost billed nothing and saying so, a finished one its cost', () => {
		const orders = mockOrders(NOW).orders;
		const lost = mockNodeDetail(MOCK_NODE, NOW)?.workloads.find((w) => w.outcome === 'lost');
		expect(lost?.billed).toEqual({ seconds: 0, cost: 0, cause: 'node' });
		expect(lost?.reason).toContain('nothing was billed');
		const finished = orders.find((o) => o.outcome === 'finished');
		expect(finished?.billed?.cause).toBe('job');
		expect(finished?.billed?.cost).toBeGreaterThan(0);
		expect(orders.filter((o) => o.phase !== 'ended').every((o) => (o.billed ?? null) === null)).toBe(true);
		const bill = mockBill(NOW).jobs;
		for (const o of orders.filter((o) => o.billed)) expect(bill.find((j) => j.order === o.order)?.cause, o.order).toBe(o.billed?.cause);
		expect(orders.find((o) => o.outcome === 'stopped')?.billed?.cause).toBe('client');
	});
});

describe('the mock templates', () => {
	it('offer couch, planted-bugs and fine-tune in the Playground, as the catalogue does, each default valid and each flag in its args once, so an order takes what the form shows', () => {
		const offered = playable(mockTemplates());
		expect(offered.map((t) => t.name)).toEqual(['couch', 'planted-bugs', 'fine-tune']);
		for (const t of offered) {
			for (const a of t.arguments ?? []) {
				expect(valueFault(a, a.default), `${t.name} ${a.flag}`).toBeNull();
				expect(t.args.filter((x) => x === a.flag), `${t.name} ${a.flag}`).toHaveLength(1);
			}
			const changed = Object.fromEntries((t.arguments ?? []).filter((a) => a.type === 'integer' || a.type === 'number').map((a) => [a.flag, String(a.max)]));
			const args = argsWith(t, { ...defaultsOf(t), ...changed });
			for (const [flag, value] of Object.entries(changed)) expect(args[args.indexOf(flag) + 1]).toBe(value);
		}
	});
});

describe('the mock Playground continuing a run (Windlet.Ui#210)', () => {
	it("offers couch the trained run that left a last.pt, and places an order that reads its output, but not another order's", () => {
		forgetMockState();
		const playground = mockPlayground(NOW);
		const couch = playground.templates.find((t) => t.name === 'couch')!;
		expect(runsFor(couch, playground.runs).map((r) => r.order)).toEqual([MOCK_TRAINED_ORDER]);
		expect(runsFor(playground.templates.find((t) => t.name === 'planted-bugs')!, playground.runs)).toEqual([]);
		expect(resumeArgsOf(couch, MOCK_TRAINED_ORDER)).toEqual(['--resume', `/input/orders/${MOCK_TRAINED_ORDER}`]);
		expect(mockPlaceOrder('c-1', [outputKeyOf(MOCK_TRAINED_ORDER)], NOW)).toEqual({ id: 'c-1', correlationId: 'c-1' });
		expect(mockPlaceOrder('c-2', [outputKeyOf('3f2a0c1e-5b6d-4e7f-8a9b-0c1d2e3f4a5b')], NOW)).toContain('Inputs:');
		forgetMockState();
	});
});

describe('the mock storage (Windlet.Ui#215)', () => {
	it("lists the stored outputs beside the objects, counts both, and deletes and forgets them as the API's commands do", () => {
		forgetMockState();
		const plan = mockRequestUpload('a', 'models/checkpoint.pt', 3, 'c-1').answer;
		expect(mockReceiveUpload(plan.upload, 3)).toBe(true);
		expect(mockCompleteUpload(plan.upload, 'c-2')).toEqual({ id: 'c-2', correlationId: 'c-2' });
		const storage = mockStorage();
		expect(storage.objects.map((o) => o.key)).toEqual(['models/checkpoint.pt']);
		expect(storage.outputs?.length).toBeGreaterThan(0);
		expect(storage.used_bytes).toBe(3 + (storage.outputs ?? []).reduce((n, o) => n + o.bytes, 0));
		expect(mockObjectUrl('models/checkpoint.pt')?.bytes).toBe(3);

		const [first] = storage.outputs ?? [];
		expect(mockForgetOutput(first!.order, 'c-3')).toEqual({ id: 'c-3', correlationId: 'c-3' });
		expect(mockStorage().outputs?.map((o) => o.order)).not.toContain(first!.order);
		expect(mockForgetOutput(first!.order, 'c-4')).toContain('not stored');

		expect(mockDeleteObject('models/checkpoint.pt', 'c-5')).toEqual({ id: 'c-5', correlationId: 'c-5' });
		expect(mockStorage().objects).toEqual([]);
		expect(mockDeleteObject('models/checkpoint.pt', 'c-6')).toContain('no such object');
		expect(mockObjectUrl('models/checkpoint.pt')).toBeNull();
		forgetMockState();
	});
});

describe('the mock stop-job (Windlet.Ui#228)', () => {
	it("stops the fixture's live order and one placed, and refuses one that has ended", () => {
		forgetMockState();
		expect(mockStopJob('o-0904', NOW)).toEqual({ id: 'o-0904', correlationId: 'o-0904' });
		const live = mockOrders(NOW + 1000).orders.find((o) => o.order === 'o-0904');
		expect(live?.outcome).toBe('stopped');
		expect(live?.ended_at).not.toBeNull();
		expect(mockStopJob('o-0904', NOW + 2000)).toBe('The order is not one of yours that has not ended.');
		expect(mockStopJob('o-0901', NOW)).toBe('The order is not one of yours that has not ended.');
		const placed = '0f6d3c1e-7a2b-4c5d-8e9f-a0b1c2d3e4f5';
		expect(mockPlaceOrder(placed, [], NOW)).toEqual({ id: placed, correlationId: placed });
		expect(mockStopJob(placed, NOW + 60_000)).toEqual({ id: placed, correlationId: placed });
		expect(mockOrders(NOW + 120_000).orders.find((o) => o.order === placed)?.outcome).toBe('stopped');
		forgetMockState();
	});
});

describe("the mock order results (Windlet.Ui#271)", () => {
	it("reads the run's results.md, results set later first and cleared back, none for an order without, and refuses one still running", () => {
		forgetMockState();
		expect(mockOrderResults('o-0901', NOW)).toMatchObject({ source: 'run', set_at: null, unread: null });
		expect(mockOrderResults('o-0903', NOW)).toEqual({ order: 'o-0903', source: null, markdown: null, set_at: null, unread: null });
		expect(mockOrderResults('o-0902', NOW)).toMatchObject({ source: null, markdown: null, unread: expect.stringContaining('256 KiB') });
		expect(mockOrderResults('o-nope', NOW)).toBeNull();
		expect(mockSetOrderResults('o-0901', '# Mine', 'c-1', NOW)).toEqual({ id: 'c-1', correlationId: 'c-1' });
		expect(mockOrderResults('o-0901', NOW)).toMatchObject({ source: 'set', markdown: '# Mine' });
		expect(mockOrders(NOW).orders.find((o) => o.order === 'o-0901')?.results_set_at).toBe(new Date(NOW).toISOString());
		expect(mockSetOrderResults('o-0904', '# Mine', 'c-2', NOW)).toContain('ended');
		forgetMockState();
		expect(mockOrderResults('o-0901', NOW)?.source).toBe('run');
		expect(mockSetOrderResults('o-0901', '# Mine', 'c-3', NOW)).toEqual({ id: 'c-3', correlationId: 'c-3' });
		expect(mockSetOrderResults('o-0901', '', 'c-4', NOW)).toEqual({ id: 'c-4', correlationId: 'c-4' });
		expect(mockOrders(NOW).orders.find((o) => o.order === 'o-0901')?.results_set_at).toBeNull();
		expect(mockOrderResults('o-0901', NOW)?.source).toBe('run');
	});
});

describe('the mock models (Windlet.Ui#276)', () => {
	it('lists the models of the stored outputs and an upload, newest first, filtered by tag, with their results, tags and names', () => {
		forgetMockState();
		const listed = mockAccountModels(null, null, NOW).models;
		expect(listed.map((m) => m.model)).toEqual(expect.arrayContaining(['orders/o-0901/', 'orders/o-0902/model/', 'models/synion/20261203-full154-epoch-3/']));
		expect(listed.map((m) => m.stored_at)).toEqual([...listed.map((m) => m.stored_at)].sort().reverse());
		expect(mockAccountModels('synion', null, NOW).models.map((m) => m.model)).toEqual(['models/synion/20261203-full154-epoch-3/']);
		expect(mockAccountModels('synion', null, NOW).tags).toEqual(['synion']);
		expect(mockAccountModelResults('models/synion/20261203-full154-epoch-3/', NOW)).toMatchObject({ source: 'upload', markdown: expect.stringContaining('# 70% solved') });
		expect(mockAccountModelResults('orders/o-0901/', NOW)).toMatchObject({ source: 'run' });
		expect(mockAccountModelResults('orders/o-0902/model/', NOW)).toMatchObject({ source: null, markdown: null, unread: expect.stringMatching(/^its order's results\.md is .* over 256 KiB/) });
		expect(mockAccountModels(null, null, NOW).models.find((m) => m.model === 'orders/o-0902/model/')?.has_results).toBe(true);
		mockSetOrderResults('o-0902', '# Kept epoch 2', 'c-9', NOW);
		expect(mockAccountModelResults('orders/o-0902/model/', NOW)).toMatchObject({ source: 'set', markdown: '# Kept epoch 2' });
		expect(mockAccountModelResults('models/none/', NOW)).toBeNull();

		expect(mockTagModel('orders/o-0901/', 'v5', true, 'c-1', NOW)).toEqual({ id: 'c-1', correlationId: 'c-1' });
		expect(mockNameModel('orders/o-0901/', 'Shakespeare', 'c-2', NOW)).toEqual({ id: 'c-2', correlationId: 'c-2' });
		expect(mockAccountModels('v5', null, NOW).models).toMatchObject([{ model: 'orders/o-0901/', name: 'Shakespeare', named: 'own', tags: ['v5'] }]);
		expect(mockTagModel('orders/o-0901/', 'v5', false, 'c-3', NOW)).toEqual({ id: 'c-3', correlationId: 'c-3' });
		mockTagModel('orders/o-0901/', 'hidden', true, 'c-h', NOW);
		expect(mockAccountModels(null, null, NOW).models.map((m) => m.model)).not.toContain('orders/o-0901/');
		expect(mockAccountModels('hidden', null, NOW).models.map((m) => m.model)).toEqual(['orders/o-0901/']);
		mockTagModel('orders/o-0901/', 'hidden', false, 'c-u', NOW);
		for (let i = 0; i < 16; i++) mockTagModel('orders/o-0901/', `t${i}`, true, `c-t${i}`, NOW);
		expect(mockTagModel('orders/o-0901/', 'hidden', true, 'c-h2', NOW)).toEqual({ id: 'c-h2', correlationId: 'c-h2' });
		expect(mockTagModel('orders/o-0901/', 'more', true, 'c-m', NOW)).toMatch(/^Tag:/);
		mockTagModel('orders/o-0901/', 'hidden', false, 'c-u2', NOW);
		for (let i = 0; i < 16; i++) mockTagModel('orders/o-0901/', `t${i}`, false, `c-r${i}`, NOW);
		expect(mockAccountModels('v5', null, NOW).models).toEqual([]);
		expect(mockTagModel('models/none/', 'v5', true, 'c-4', NOW)).toContain('Model:');
		forgetMockState();
		expect(mockAccountModels(null, null, NOW).models.find((m) => m.model === 'orders/o-0901/')?.named).toBe('made');
	});
});
