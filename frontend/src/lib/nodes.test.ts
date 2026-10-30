import { describe, expect, it } from 'vitest';
import type { Node } from './apiTypes';
import { mockHostCpu, mockRtx5090 } from './mockFixtures';
import { applyNodeState, deviceSizes, nodeBadge, retiredLast, stopText } from './nodes';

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

describe('a retired node', () => {
	it('reads Retired, never up or lost, never pulses and takes no order', () => {
		const retired = { label: 'Retired', tone: '', live: false, closed: false, takesOrders: false, noOrders: 'retired: no order is placed on it' };
		expect(nodeBadge({ state: 'lost', status: 'retired' })).toEqual(retired);
		expect(nodeBadge({ state: 'up', status: 'retired' })).toEqual(retired);
	});

	it('leaves an open node its state, taking orders', () => {
		expect(nodeBadge({ state: 'up', status: 'open' })).toEqual({ label: 'Up', tone: 'success', live: true, closed: false, takesOrders: true, noOrders: null });
	});

	it('marks a closed node closed, taking no order, whatever its state', () => {
		expect(nodeBadge({ state: 'lost', status: 'closed' })).toEqual({ label: 'Lost', tone: 'danger', live: false, closed: true, takesOrders: false, noOrders: 'closed: no order is placed on it' });
		expect(nodeBadge({ state: 'up', status: 'closed' })).toMatchObject({ label: 'Up', closed: true, takesOrders: false });
	});

	it('takes orders only once open, as the market places them', () => {
		expect(nodeBadge({ state: 'registered', status: 'onboarding' })).toMatchObject({ takesOrders: false, closed: false, noOrders: 'not open yet: no order is placed on it' });
		expect(nodeBadge({ state: 'up', status: 'onboarded' })).toMatchObject({ takesOrders: false, closed: false, noOrders: 'not open yet: no order is placed on it' });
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
