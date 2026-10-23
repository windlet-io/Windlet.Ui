import { describe, expect, it } from 'vitest';
import type { Node } from './apiTypes';
import { applyNodeState } from './nodes';

const node: Node = {
	name: 'node-a1',
	state: 'registered',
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
