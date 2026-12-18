import { describe, expect, it } from 'vitest';
import type { Node, Order, OwnModel } from './apiTypes';
import { mockHostCpu, mockRtx5090 } from './mockFixtures';
import { applyNodeState, cardsOf, DRAINING, HELD, heldText, IDLE_NOTICE, idleSince, appliedQuery, cardModels, machineGroups, machinesWithCards, newerBuildOf, NO_ROOM, nodesShown, nodeBadge, nodeDetails, NOT_UP, ordersBlocked, retiredApart, shortBuild, shortDeviceId } from './nodes';

const node: Node = {
	name: 'node-a1',
	state: 'registered',
	status: 'open',
	driver: null,
	registered_at: '2026-10-20T09:00:00.000Z',
	observed_at: '2026-10-20T10:00:00.000Z',
	devices: []
};

describe('newerBuildOf', () => {
	it('names the released build a machine is behind, and none it runs, could not install or will never take', () => {
		const behind: Node = { ...node, build: 'a', wanted_build: 'b' };
		expect(newerBuildOf(behind)).toBe('b');
		expect(newerBuildOf({ ...behind, failed_build: 'older' })).toBe('b');
		expect(newerBuildOf({ ...behind, build: 'b' })).toBeNull();
		expect(newerBuildOf({ ...behind, failed_build: 'b' })).toBeNull();
		expect(newerBuildOf({ ...behind, status: 'retired' })).toBeNull();
		expect(newerBuildOf({ ...behind, wanted_build: null })).toBeNull();
		expect(newerBuildOf({ ...behind, build: null })).toBeNull();
	});
});

describe('applyNodeState', () => {
	it('moves a registered node up, then lost, stamping when it was seen', () => {
		const [up] = applyNodeState([node], { name: 'node-a1', state: 'up', at: '2026-10-20T10:01:00.000Z' });
		expect(up).toMatchObject({ state: 'up', observed_at: '2026-10-20T10:01:00.000Z' });
		const [lost] = applyNodeState([up!], { name: 'node-a1', state: 'lost', at: '2026-10-20T11:00:00.000Z' });
		expect(lost?.state).toBe('lost');
	});

	it('keeps a queried state newer than the change', () => {
		const lost: Node = { ...node, state: 'lost', observed_at: '2026-10-20T10:05:00.000Z' };
		expect(applyNodeState([lost], { name: 'node-a1', state: 'up', at: '2026-10-20T10:00:00.000Z' })).toEqual([lost]);
	});

	it('orders times by their instant, whatever their form', () => {
		const seen = { ...node, observed_at: '2026-10-20T10:00:01.500Z' };
		expect(applyNodeState([seen], { name: 'node-a1', state: 'up', at: '2026-10-20T10:00:01Z' })).toEqual([seen]);
		expect(applyNodeState([seen], { name: 'node-a1', state: 'up', at: '2026-10-20T11:00:02+01:00' })[0]?.state).toBe('up');
	});

	it('applies any change to a node not heard yet', () => {
		const unheard: Node = { ...node, observed_at: null };
		expect(applyNodeState([unheard], { name: 'node-a1', state: 'up', at: '2026-10-20T10:01:00.000Z' })).toEqual([{ ...node, state: 'up', observed_at: '2026-10-20T10:01:00.000Z' }]);
	});

	it('leaves other nodes alone', () => {
		expect(applyNodeState([node], { name: 'other', state: 'up', at: 'x' })).toEqual([node]);
	});
});

describe('an idle node', () => {
	it('is one the market said idle that is still open and up (Windlet.Ui#204)', () => {
		const since = '2026-11-23T20:00:00Z';
		expect(idleSince({ state: 'up', status: 'open', idle_since: since })).toBe(since);
		expect(idleSince({ state: 'up', status: 'open', idle_since: null })).toBeNull();
		expect(idleSince({ state: 'up', status: 'open' })).toBeNull();
		expect(idleSince({ state: 'up', status: 'open', idle_since: '' })).toBeNull();
	});

	it('is never one that is closed, retired, not open yet or not up, whatever a stale read says', () => {
		const since = '2026-11-23T20:00:00Z';
		for (const status of ['closed', 'retired', 'onboarding', 'onboarded'] as const) expect(idleSince({ state: 'up', status, idle_since: since })).toBeNull();
		for (const state of ['lost', 'registered'] as const) expect(idleSince({ state, status: 'open', idle_since: since })).toBeNull();
	});

	it('says a rented machine is charged until deleted and what to do, without saying every node is rented, since the API does not tell', () => {
		expect(IDLE_NOTICE).toContain('If it is a machine you rent, its provider charges for it until it is deleted');
		expect(IDLE_NOTICE).toContain('ask your agent to give it back');
		expect(IDLE_NOTICE).not.toContain('A machine you rent is charged');
		expect(IDLE_NOTICE).not.toContain('here');
	});
});

describe('a retired node', () => {
	it('reads Retired, never up or lost, never pulses and takes no order', () => {
		const retired = { label: 'Retired', tone: '', live: false, closed: false, takesOrders: false, noOrders: 'retired: no order is placed on it', held: false, draining: false };
		expect(nodeBadge({ state: 'lost', status: 'retired' })).toEqual(retired);
		expect(nodeBadge({ state: 'up', status: 'retired', held: 'its build is too old', draining: true })).toEqual(retired);
	});

	it('leaves an open node its state, taking orders', () => {
		expect(nodeBadge({ state: 'up', status: 'open' })).toEqual({ label: 'Up', tone: 'success', live: true, closed: false, takesOrders: true, noOrders: null, held: false, draining: false });
	});

	it('marks a closed node closed, taking no order, whatever its state', () => {
		expect(nodeBadge({ state: 'lost', status: 'closed' })).toEqual({ label: 'Lost', tone: 'danger', live: false, closed: true, takesOrders: false, noOrders: 'closed: no order is placed on it', held: false, draining: false });
		expect(nodeBadge({ state: 'up', status: 'closed' })).toMatchObject({ label: 'Up', closed: true, takesOrders: false });
	});

	it('takes orders only once open, as the market places them', () => {
		expect(nodeBadge({ state: 'registered', status: 'onboarding' })).toMatchObject({ takesOrders: false, closed: false, noOrders: 'not open yet: no order is placed on it' });
		expect(nodeBadge({ state: 'up', status: 'onboarded' })).toMatchObject({ takesOrders: false, closed: false, noOrders: 'not open yet: no order is placed on it' });
	});

	it('says a held node takes no order because of its build, whatever its state, and a draining one because it upgrades itself', () => {
		expect(nodeBadge({ state: 'up', status: 'open', held: "This node's build speaks the node's contract 0" })).toMatchObject({ label: 'Up', takesOrders: false, held: true, draining: false, noOrders: HELD });
		expect(nodeBadge({ state: 'up', status: 'open', draining: true })).toMatchObject({ takesOrders: false, held: false, draining: true, noOrders: DRAINING });
		expect(nodeBadge({ state: 'up', status: 'open', held: 'old', draining: true })).toMatchObject({ held: true, draining: false, noOrders: HELD });
		expect(nodeBadge({ state: 'up', status: 'open', held: null, draining: false })).toMatchObject({ takesOrders: true, noOrders: null });
	});

	it('gives a closed node its own reason before the hold', () => {
		expect(nodeBadge({ state: 'up', status: 'closed', held: 'old' })).toMatchObject({ noOrders: 'closed: no order is placed on it', held: true });
	});

	it('shortens a build to its first seven characters, and none to none', () => {
		expect(shortBuild('ede6a97f148b0c26a290853325ff2153750b223e')).toBe('ede6a97');
		expect(shortBuild(null)).toBeNull();
		expect(shortBuild(undefined)).toBeNull();
	});

	it('is set apart from the nodes still serving, a closed one among them, each side in its own order', () => {
		const a = { ...node, name: 'a', status: 'retired' as const };
		const b = { ...node, name: 'b' };
		const c = { ...node, name: 'c', status: 'retired' as const };
		const d = { ...node, name: 'd', status: 'closed' as const };
		const apart = retiredApart([a, b, c, d]);
		expect(apart.serving.map((n) => n.name)).toEqual(['b', 'd']);
		expect(apart.retired.map((n) => n.name)).toEqual(['a', 'c']);
	});
});

describe("what a node's page reads first (Windlet.Ui#229)", () => {
	it('shortens a GPU id for the table, keeping a short one whole', () => {
		expect(shortDeviceId('GPU-461205f8-3c5c-6e9d-93c9-06512b890b38')).toBe('GPU-461205f8…');
		expect(shortDeviceId('gpu-0')).toBe('gpu-0');
		expect(shortDeviceId('MIG-0123456789')).toBe('MIG-0123456789');
	});

	it("counts the cards for orders and those its owner holds, never the host's CPU", () => {
		const free = mockRtx5090({ availability: { state: 'free' } });
		const held = mockRtx5090({ id: 'gpu-1', availability: { state: 'busy' } });
		expect(cardsOf([free, held, mockHostCpu()])).toEqual({ cards: 2, held: 1 });
		expect(cardsOf([free])).toEqual({ cards: 1, held: 0 });
		expect(heldText(0)).toBe('none held by its owner');
		expect(heldText(1)).toBe('1 held by its owner');
	});

	it('offers no card for orders on a node that is not up, since the market places only on nodes up, its status reason first', () => {
		expect(ordersBlocked({ state: 'up', status: 'open' })).toBeNull();
		expect(ordersBlocked({ state: 'lost', status: 'open' })).toBe(NOT_UP.lost);
		expect(ordersBlocked({ state: 'registered', status: 'open' })).toBe(NOT_UP.registered);
		expect(ordersBlocked({ state: 'lost', status: 'closed' })).toBe('closed: no order is placed on it');
		expect(ordersBlocked({ state: 'up', status: 'open', draining: true })).toBe(DRAINING);
	});

	it('puts registered, driver, build and contract on one line, leaving out what the node has not said', () => {
		const date = (iso: string) => iso.slice(0, 10);
		expect(nodeDetails({ registered_at: '2026-11-24T20:00:00Z', driver: '580.159.03', build: 'c95e8f9e4e85d0dc', contract: 2 }, date)).toEqual(['registered 2026-11-24', 'driver 580.159.03', 'build c95e8f9', 'contract 2']);
		expect(nodeDetails({ registered_at: '2026-11-24T20:00:00Z', driver: null, build: null, contract: null }, date)).toEqual(['registered 2026-11-24']);
		expect(nodeDetails({ registered_at: '2026-11-24T20:00:00Z', driver: null, contract: 0 }, date)).toEqual(['registered 2026-11-24', 'contract 0']);
	});
});

describe('machinesWithCards', () => {
	const order = (id: string, phase: Order['phase'], where: { node: string; device: string } | null): Order => ({
		job: id, order: id, cloud: 'windlet', size: null, asked: 'own', phase, attempt: 1, queued_at: '2026-11-28T09:00:00Z',
		started_at: phase === 'running' ? '2026-11-28T09:01:00Z' : null, ended_at: phase === 'ended' ? '2026-11-28T09:30:00Z' : null,
		outcome: phase === 'ended' ? 'finished' : null, reason: null, deadline_seconds: 600, receipt: null, node: where?.node ?? null, device: where?.device ?? null
	});

	it('lists the serving machines by name, each with its cards and what each runs now, leaving out the retired and the host CPU', () => {
		const a = { ...mockRtx5090(), id: 'GPU-a' };
		const b = { ...mockRtx5090(), id: 'GPU-b' };
		const nodes: Node[] = [
			{ ...node, name: 'node-b', state: 'up', devices: [mockHostCpu(), a, b] },
			{ ...node, name: 'node-a', state: 'up', devices: [{ ...mockRtx5090(), id: 'GPU-c', availability: { state: 'busy' } }] },
			{ ...node, name: 'node-old', state: 'up', status: 'retired', devices: [a] }
		];
		const machines = machinesWithCards(nodes, [order('o-1', 'running', { node: 'node-b', device: 'GPU-b' }), order('o-0', 'ended', { node: 'node-b', device: 'GPU-a' }), order('o-q', 'queued', null)]);
		expect(machines.map((m) => m.node.name)).toEqual(['node-a', 'node-b']);
		expect(machines[0]!.cards.map((c) => [c.id, c.now, c.order?.order ?? null])).toEqual([['GPU-c', 'held', null]]);
		expect(machines[1]!.cards.map((c) => [c.id, c.model, c.now, c.order?.order ?? null])).toEqual([
			['GPU-a', a.name, 'free', null],
			['GPU-b', b.name, 'running', 'o-1']
		]);
	});

	it('says a card placed but not yet running is getting ready, and a running order wins over one waiting behind it', () => {
		const gpu = { ...mockRtx5090(), id: 'GPU-a' };
		const where = { node: 'node-a1', device: 'GPU-a' };
		const [m] = machinesWithCards([{ ...node, state: 'up', devices: [gpu] }], [order('o-p', 'pulling', where)]);
		expect(m!.cards[0]).toMatchObject({ now: 'starting', order: { order: 'o-p' } });
		const [both] = machinesWithCards([{ ...node, state: 'up', devices: [gpu] }], [order('o-q', 'queued', where), order('o-r', 'running', where)]);
		expect(both!.cards[0]).toMatchObject({ now: 'running', order: { order: 'o-r' } });
	});

	it("says why no order goes to a machine that is not up or not open, and names no order on another machine's card of the same id", () => {
		const gpu = { ...mockRtx5090(), id: 'GPU-a' };
		const [lost] = machinesWithCards([{ ...node, state: 'lost', devices: [gpu] }], [order('o-1', 'running', { node: 'elsewhere', device: 'GPU-a' })]);
		expect(lost!.blocked).toBe(NOT_UP.lost);
		expect(lost!.cards[0]).toMatchObject({ now: 'blocked', why: NOT_UP.lost, order: null });
		const [closed] = machinesWithCards([{ ...node, state: 'up', status: 'closed', devices: [gpu] }], []);
		expect(closed!.cards[0]!.now).toBe('blocked');
	});

	it('counts a running and a getting-ready card as busy, never a held, full or free one, and offers Order on the first card of each model only', () => {
		const gpu = (id: string, name = mockRtx5090().name) => ({ ...mockRtx5090(), id, name });
		const devices = [gpu('GPU-a'), gpu('GPU-b'), gpu('GPU-c', 'NVIDIA A100'), gpu('GPU-d'), { ...gpu('GPU-e'), availability: { state: 'busy' as const } }, gpu('GPU-f', 'NVIDIA A100')];
		const at = (device: string) => ({ node: 'node-a1', device });
		const own: OwnModel[] = [{ model: 'NVIDIA A100', memory_bytes: 1, compute: { api: 'cuda' }, disk_bytes: null, devices: 2, devices_free: 0, short_of: ['booked'] }];
		const [m] = machinesWithCards([{ ...node, state: 'up', devices }], [order('o-r', 'running', at('GPU-a')), order('o-p', 'pulling', at('GPU-d'))], own);
		expect(m!.cards.map((c) => [c.id, c.now, c.firstOfModel])).toEqual([
			['GPU-a', 'running', true],
			['GPU-b', 'free', false],
			['GPU-c', 'full', true],
			['GPU-d', 'starting', false],
			['GPU-e', 'held', false],
			['GPU-f', 'full', false]
		]);
		expect(m!.busy).toBe(2);
	});

	it("names each model of a machine's cards once, never its host CPU", () => {
		const gpu = (id: string, name = mockRtx5090().name) => ({ ...mockRtx5090(), id, name });
		expect(cardModels({ devices: [mockHostCpu(), gpu('GPU-a'), gpu('GPU-b'), gpu('MIG-1', 'NVIDIA A100 MIG 1g.10gb')] })).toEqual([mockRtx5090().name, 'NVIDIA A100 MIG 1g.10gb']);
		expect(cardModels({ devices: [mockHostCpu()] })).toEqual([]);
	});

	it('keeps the machines last read when a later read could not reach them, and takes a read that did', () => {
		const held: Node[] = [{ ...node, name: 'held-one' }];
		const fresh: Node[] = [{ ...node, name: 'fresh-one' }];
		expect(nodesShown(held, { nodes: [], nodesUnavailable: true })).toBe(held);
		expect(nodesShown(held, { nodes: fresh, nodesUnavailable: false })).toBe(fresh);
		expect(nodesShown(held, { nodes: [] })).toEqual([]);
		expect(nodesShown([], { nodes: [], nodesUnavailable: true })).toEqual([]);
		expect(nodesShown(held, null)).toBe(held);
	});

	it("says a card the menu has no room for queues, in the menu's words, though its own reading says free", () => {
		const gpu = { ...mockRtx5090(), id: 'GPU-a' };
		const own = (devices_free: number, short_of?: string[]): OwnModel[] => [{ model: gpu.name, memory_bytes: gpu.memory.total_bytes, compute: { api: 'cuda' }, disk_bytes: null, devices: 2, devices_free, short_of }];
		const up: Node = { ...node, state: 'up', devices: [gpu] };
		expect(machinesWithCards([up], [], own(0, ['booked']))[0]!.cards[0]).toMatchObject({ now: 'full', why: NO_ROOM });
		expect(machinesWithCards([up], [], own(0, ['disk']))[0]!.cards[0]!.why).toBe('no room now: a node is short of disk, so an order queues');
		expect(machinesWithCards([up], [], own(1))[0]!.cards[0]).toMatchObject({ now: 'free', why: null });
		expect(machinesWithCards([up], [], null)[0]!.cards[0]!.now).toBe('free');
	});

	it('puts the machines with cards first, those up before the rest, then by name', () => {
		const gpu = mockRtx5090();
		const nodes: Node[] = [
			{ ...node, name: 'a-bare', state: 'up', devices: [mockHostCpu()] },
			{ ...node, name: 'b-lost', state: 'lost', devices: [gpu] },
			{ ...node, name: 'c-up', state: 'up', devices: [gpu] }
		];
		expect(machinesWithCards(nodes, []).map((m) => m.node.name)).toEqual(['c-up', 'b-lost', 'a-bare']);
	});
});

describe('machineGroups', () => {
	const gpu = mockRtx5090();
	const machines = machinesWithCards([
		{ ...node, name: 'lab-up', state: 'up', devices: [gpu] },
		{ ...node, name: 'lab-lost', state: 'lost', devices: [gpu] },
		{ ...node, name: 'lab-new', state: 'registered', devices: [] },
		{ ...node, name: 'lab-bare', state: 'up', devices: [mockHostCpu()] },
		{ ...node, name: 'lab-a100', state: 'up', devices: [{ ...gpu, name: 'NVIDIA A100 80GB PCIe' }] }
	], []);
	const names = (ms: { node: { name: string } }[]) => ms.map((m) => m.node.name);

	it('gives a tile to a machine with cards that is not lost, keeps one waiting for its first report in sight, and folds the lost and the cardless away', () => {
		const g = machineGroups(machines);
		expect(names(g.tiles)).toEqual(['lab-a100', 'lab-up']);
		expect(names(g.waiting)).toEqual(['lab-new']);
		expect(names(g.away)).toEqual(['lab-lost', 'lab-bare']);
	});

	it("finds machines by every word typed, in their name or a card's model, whatever the case", () => {
		expect(names(machineGroups(machines, 'a100').tiles)).toEqual(['lab-a100']);
		expect(names(machineGroups(machines, 'RTX lost').away)).toEqual(['lab-lost']);
		expect(machineGroups(machines, 'nowhere')).toEqual({ tiles: [], waiting: [], away: [] });
	});
});

describe('appliedQuery', () => {
	it('applies what was typed only while the search shows, past SEARCH_FROM machines, so a search never hides machines once its field is gone', () => {
		expect(appliedQuery(7, ' a100 ')).toBe('a100');
		expect(appliedQuery(6, 'a100')).toBe('');
		expect(appliedQuery(0, 'a100')).toBe('');
	});
});
