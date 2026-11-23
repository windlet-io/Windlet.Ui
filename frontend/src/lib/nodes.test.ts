import { describe, expect, it } from 'vitest';
import type { Node } from './apiTypes';
import { mockHostCpu, mockRtx5090 } from './mockFixtures';
import { applyNodeState, deviceSizes, DRAINING, floorRows, floorsMissed, floorsShown, HELD, IDLE_NOTICE, idleSince, nodeBadge, retiredLast, shortBuild, stopText } from './nodes';

const node: Node = {
	name: 'node-a1',
	state: 'registered',
	status: 'open',
	driver: null,
	registered_at: '2026-10-20T09:00:00.000Z',
	observed_at: '2026-10-20T10:00:00.000Z',
	devices: []
};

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
	it('is one the market said idle that is still open and up (spec#333)', () => {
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

	it('says a rented machine is charged until deleted, and what to do', () => {
		expect(IDLE_NOTICE).toContain('charged by its provider until you delete it');
		expect(IDLE_NOTICE).toContain('ask your agent to give it back');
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

	it('comes after the nodes still serving, each side in its own order', () => {
		const a = { ...node, name: 'a', status: 'retired' as const };
		const b = { ...node, name: 'b' };
		const c = { ...node, name: 'c', status: 'retired' as const };
		const d = { ...node, name: 'd', status: 'closed' as const };
		expect(retiredLast([a, b, c, d]).map((n) => n.name)).toEqual(['b', 'd', 'a', 'c']);
	});
});

describe('deviceSizes', () => {
	const GIB = 1024 ** 3;

	it('says the size each device sells as and what the next one needs, leaving out the CPU', () => {
		const lines = deviceSizes({
			devices: [mockRtx5090(), mockHostCpu()],
			sizes: [
				{ device: 'gpu-0', sells_as: ['small'], next: { size: 'medium', stopped_by: [{ floor: 'host_memory', needs_bytes: 24 * GIB, has_bytes: 16 * GIB }] } },
				{ device: 'cpu', sells_as: [], next: { size: 'small', stopped_by: [{ floor: 'compute', needs_compute: 'cuda 12', has_compute: null }] } }
			]
		});
		expect(lines).toEqual([
			{ device: 'gpu-0', name: 'NVIDIA GeForce RTX 5090', sellsAs: 'small', next: 'medium', stops: ['24 GiB of host memory for its jobs, 16 GiB given (WINDLET_JOB_MEMORY)'] }
		]);
	});

	it('names the largest size a device sells as, and no next one past the menu', () => {
		const [line] = deviceSizes({ devices: [mockRtx5090()], sizes: [{ device: 'gpu-0', sells_as: ['medium', 'large'], next: null }] });
		expect(line).toMatchObject({ sellsAs: 'large', next: null, stops: [] });
	});

	it('says nothing for a node that told no sizes, as one read before the platform did', () => {
		expect(deviceSizes({ devices: [mockRtx5090()] })).toEqual([]);
	});

	it('words each floor by what is missing', () => {
		expect(stopText({ floor: 'device_memory', needs_bytes: 77.6 * GIB, has_bytes: 31.8 * GIB })).toBe('46 GiB more device memory');
		expect(stopText({ floor: 'host_memory', needs_bytes: 32 * GIB, has_bytes: null })).toBe('32 GiB of host memory for its jobs; the node does not say what it gives');
		expect(stopText({ floor: 'compute', needs_compute: 'cuda 12.8', has_compute: 'cuda 12.4' })).toBe('cuda 12.8, the device has cuda 12.4');
		expect(stopText({ floor: 'compute', needs_compute: 'cuda 12', has_compute: null })).toBe('cuda 12, which the device lacks');
		expect(stopText({ floor: 'device_memory', needs_bytes: null, has_bytes: 31.8 * GIB })).toBe('more device memory');
		expect(stopText({ floor: 'host_memory', needs_bytes: null, has_bytes: 16 * GIB })).toBe('more host memory for its jobs, 16 GiB given (WINDLET_JOB_MEMORY)');
		expect(stopText({ floor: 'disk', needs_bytes: 200 * GIB, has_bytes: 116 * GIB })).toBe('200 GiB of free disk for its jobs, 116 GiB free');
		expect(stopText({ floor: 'disk', needs_bytes: null, has_bytes: null })).toBe('more free disk for its jobs');
	});
});

describe('floorRows', () => {
	const GiB = 1024 ** 3;
	const node = {
		floors: [
			{ size: 'small', met: true, floors: [{ floor: 'host_memory' as const, needs: 16 * GiB, has: 64 * GiB, met: true }] },
			{
				size: 'large',
				met: false,
				floors: [
					{ floor: 'host_memory' as const, needs: 28 * GiB, has: 64 * GiB, met: true },
					{ floor: 'image_room' as const, needs: 50 * GiB, has: 5 * GiB, met: false },
					{ floor: 'download' as const, needs: 15_000_000, has: null, met: false }
				]
			}
		]
	};

	it('lays each size out with what the node has of what it needs, and names only the floors some size has', () => {
		const rows = floorRows(node);
		expect(rows.map((r) => [r.size, r.met])).toEqual([
			['small', true],
			['large', false]
		]);
		expect(rows[1]!.cells.image_room).toEqual({ floor: 'image_room', met: false, text: '5 GiB of 50 GiB' });
		expect(rows[1]!.cells.download?.text).toBe('not said of 14 MiB/s');
		expect(rows[0]!.cells.image_room).toBeUndefined();
		expect(floorsShown(rows)).toEqual(['host_memory', 'image_room', 'download']);
		expect(floorsMissed(rows)).toEqual(['image_room', 'download']);
	});

	it('shows a missed floor apart from its need when rounding would make them read the same', () => {
		const [row] = floorRows({ floors: [{ size: 'xlarge', met: false, floors: [{ floor: 'image_room', needs: 50 * GiB, has: 49.6 * GiB, met: false }, { floor: 'download', needs: 13_000_000, has: 12_530_000, met: false }] }] });
		expect(row!.cells.image_room?.text).toBe('49.6 GiB of 50 GiB');
		expect(row!.cells.download?.text).toBe('11.9 MiB/s of 12.4 MiB/s');
		expect(stopText({ floor: 'image_room', needs_bytes: 50 * GiB, has_bytes: 49.6 * GiB })).toContain('of 50 GiB, 49.6 GiB now');
	});

	it('never reads a missed floor as its need or above it, however close', () => {
		const [row] = floorRows({ floors: [{ size: 'xlarge', met: false, floors: [{ floor: 'image_room', needs: 50 * GiB, has: 50 * GiB - 2 * 1024 ** 2, met: false }] }] });
		expect(row!.cells.image_room?.text).toBe('49.998 GiB of 50 GiB');
		expect(stopText({ floor: 'download', needs_bytes: 13_000_000, has_bytes: 12_600_000 })).toBe('a link of 12.4 MiB/s, 12 MiB/s measured');
		expect(stopText({ floor: 'image_room', needs_bytes: 50.4 * GiB, has_bytes: 50.2 * GiB })).toContain('an image of 50.4 GiB, 50.2 GiB now');
		expect(stopText({ floor: 'image_room', needs_bytes: 50 * GiB, has_bytes: 50 * GiB - 1 })).toContain('of 50 GiB, 49.999999999 GiB now');
		const [edge] = floorRows({ floors: [{ size: 'small', met: false, floors: [{ floor: 'image_room', needs: GiB, has: GiB - 100 * 1024, met: false }] }] });
		expect(edge!.cells.image_room?.text).toBe('0.9999 GiB of 1 GiB');
		expect(stopText({ floor: 'download', needs_bytes: 1024 ** 2, has_bytes: 1024 ** 2 - 1 })).toBe('a link of 1 MiB/s, 0.999999 MiB/s measured');
		expect(stopText({ floor: 'image_room', needs_bytes: 1.04 * GiB, has_bytes: 1023.7 * 1024 ** 2 })).toContain('an image of 1.04 GiB, 1 GiB now');
		expect(stopText({ floor: 'image_room', needs_bytes: 50 * GiB, has_bytes: 500 * 1024 ** 2 })).toContain('an image of 50 GiB, 500 MiB now');
	});

	it('is nothing for a node read before floors were served', () => {
		expect(floorRows({})).toEqual([]);
		expect(floorsShown([])).toEqual([]);
	});

	it('words the new stops with what raises them', () => {
		expect(stopText({ floor: 'image_room', needs_bytes: 50 * GiB, has_bytes: 5 * GiB })).toContain('WINDLET_IMAGE_BOUND');
		expect(stopText({ floor: 'download', needs_bytes: 15_000_000, has_bytes: null })).toBe('a link of 14 MiB/s; the node measured none');
	});
});
