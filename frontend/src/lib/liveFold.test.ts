import { describe, expect, it } from 'vitest';
import type { CloudEventEnvelope, Node, Order, Workload } from './apiTypes';
import { applyEnvelope, EMPTY_LIVE, foldNodeWorkloads, foldOrders, isJobFact, layNodeStates, startsAndEnds, type LiveState } from './liveFold';

const t = (s: number) => new Date(Date.UTC(2026, 9, 22, 10, 0, s)).toISOString();
let n = 0;
const ev = (s: number, type: string, data: Record<string, unknown>, correlationid?: string): CloudEventEnvelope => ({
	id: `e-${++n}`,
	type,
	time: t(s),
	data,
	...(correlationid ? { correlationid } : {})
});
const receipt = { size: 'medium', price_per_second: 0.00011, currency: 'GBP' };

function play(events: CloudEventEnvelope[], from: LiveState = EMPTY_LIVE): LiveState {
	return events.reduce(applyEnvelope, from);
}

const order: Order = {
	job: null,
	order: 'o-1',
	cloud: 'windlet',
	size: 'medium',
	phase: 'queued',
	attempt: 1,
	queued_at: t(0),
	started_at: null,
	ended_at: null,
	outcome: null,
	reason: null,
	deadline_seconds: 3600,
	receipt: null
};

describe('applyEnvelope', () => {
	it('keeps the job facts for the fold, with their correlation', () => {
		const s = play([ev(0, 'JobQueued', { order: 'o-1' }, 'c-1'), ev(1, 'JobFailed', { job: 'o-1', reason: 'the node that ran it was lost' }, 'c-1')]);
		expect(s.facts).toEqual([
			{ type: 'JobQueued', time: t(0), correlationid: 'c-1', data: { order: 'o-1' } },
			{ type: 'JobFailed', time: t(1), correlationid: 'c-1', data: { job: 'o-1', reason: 'the node that ran it was lost' } }
		]);
	});

	it('sets a node state from NodeStateChanged, the latest winning', () => {
		const s = play([ev(1, 'NodeStateChanged', { node: 'node-a1', state: 'up' }), ev(9, 'NodeStateChanged', { node: 'node-a1', state: 'lost' })]);
		expect(s.nodes).toEqual({ 'node-a1': { name: 'node-a1', state: 'lost', at: t(9) } });
	});

	it('ignores other types, malformed node states and events it already has', () => {
		const queued = ev(0, 'JobQueued', { order: 'o-1' });
		const s = play([queued, ev(1, 'DeploymentReady', {}), ev(2, 'NodeStateChanged', { node: 'node-a1', state: 'joining' }), queued]);
		expect(s.facts).toHaveLength(1);
		expect(s.nodes).toEqual({});
		expect(applyEnvelope(s, queued)).toBe(s);
	});

	it('knows the job facts', () => {
		expect(isJobFact('JobStarted')).toBe(true);
		expect(isJobFact('PeerLost')).toBe(false);
		expect(isJobFact('JobStopping')).toBe(false);
		expect(isJobFact('NodeStateChanged')).toBe(false);
	});
});

describe('folding the stream onto what the query returned', () => {
	const stream = [
		ev(0, 'JobQueued', { order: 'o-1', size: 'medium' }, 'c-1'),
		ev(1, 'JobPlaced', { job: 'o-1', peer: 'node-a1', device: 'gpu-0', receipt }, 'c-1'),
		ev(2, 'JobStarted', { job: 'j-1', order: 'o-1', peer: 'node-a1', receipt }, 'c-1'),
		ev(3, 'JobQueued', { order: 'o-2', size: 'large', holder: '52d04e1b' }, 'c-2'),
		ev(4, 'JobPlaced', { job: 'o-2', peer: 'node-a1', device: 'gpu-0', receipt }, 'c-2')
	];

	it('moves the account own order and never names its node', () => {
		const [o, ...rest] = foldOrders([order], play(stream).facts);
		expect(rest).toEqual([]);
		expect(o).toMatchObject({ order: 'o-1', job: 'j-1', phase: 'running', started_at: t(2), receipt });
		expect(o).not.toHaveProperty('node');
		expect(o).not.toHaveProperty('holder');
	});

	it('returns the rows untouched with no facts', () => {
		const rows = [order];
		expect(foldOrders(rows, [])).toBe(rows);
	});

	it('shows a node the workloads placed on it, with their holder', () => {
		const rows = foldNodeWorkloads([], play(stream).facts, 'node-a1');
		expect(rows.map((w) => [w.order, w.holder, w.phase])).toEqual([
			['o-2', '52d04e1b', 'pulling'],
			['o-1', 'self', 'running']
		]);
		expect(foldNodeWorkloads([], play(stream).facts, 'node-b2')).toEqual([]);
	});

	it('keeps a queried workload and moves it on', () => {
		const queried: Workload = { ...order, order: 'o-3', job: 'j-3', phase: 'running', started_at: t(0), node: 'node-a1', device: 'gpu-0', holder: '17f3a9c0' };
		const [w] = foldNodeWorkloads([queried], play([ev(5, 'JobFinished', { job: 'j-3' })]).facts, 'node-a1');
		expect(w).toMatchObject({ order: 'o-3', phase: 'ended', outcome: 'finished', ended_at: t(5) });
	});

	it('lays live node states over the queried nodes', () => {
		const node: Node = { name: 'node-a1', state: 'registered', driver: null, registered_at: t(0), observed_at: t(0), devices: [] };
		const s = play([ev(3, 'NodeStateChanged', { node: 'node-a1', state: 'up' })]);
		expect(layNodeStates([node], s.nodes)).toEqual([{ ...node, state: 'up', observed_at: t(3) }]);
	});

	it('counts the facts that start or end a workload', () => {
		expect(startsAndEnds(play([...stream, ev(6, 'JobFinished', { job: 'j-1' })]).facts)).toBe(2);
		expect(startsAndEnds([{ type: 'PeerLost', time: t(7), data: { peer: 'node-a1' } }])).toBe(0);
	});
});
