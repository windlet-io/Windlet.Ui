import { describe, expect, it } from 'vitest';
import type { Node } from './apiTypes';
import { applyNodeState, nodeBadge, nodesUp, retiredLast } from './nodes';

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

	it('is left out of the nodes up and of the nodes they are counted against', () => {
		const nodes: Pick<Node, 'state' | 'status'>[] = [
			{ state: 'up', status: 'open' },
			{ state: 'lost', status: 'closed' },
			{ state: 'lost', status: 'retired' },
			{ state: 'up', status: 'retired' }
		];
		expect(nodesUp(nodes)).toEqual({ up: 1, total: 2 });
		expect(nodesUp([])).toEqual({ up: 0, total: 0 });
	});

	it('comes after the nodes still serving, each side in its own order', () => {
		const a = { ...node, name: 'a', status: 'retired' as const };
		const b = { ...node, name: 'b' };
		const c = { ...node, name: 'c', status: 'retired' as const };
		const d = { ...node, name: 'd', status: 'closed' as const };
		expect(retiredLast([a, b, c, d]).map((n) => n.name)).toEqual(['b', 'd', 'a', 'c']);
	});
});
