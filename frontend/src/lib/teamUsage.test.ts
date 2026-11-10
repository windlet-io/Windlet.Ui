import { describe, expect, it } from 'vitest';
import type { Usage } from './apiTypes.js';
import { cardRows, fromFor, memberRows, periodOf, periodRead } from './teamUsage.js';

const usage: Usage = {
	from: '2026-11-03T00:00:00Z',
	to: '2026-11-10T00:00:00Z',
	jobs: [],
	totals: [],
	window_seconds: 604_800,
	nodes: [
		{
			node: 'lab-h100',
			seconds: 7200,
			gpus: [
				{ device: 'gpu-0', model: 'NVIDIA H100 80GB HBM3', seconds: 7200, busy_share: 0.0119 },
				{ device: 'gpu-1', model: 'NVIDIA H100 80GB HBM3', seconds: 0, busy_share: 0 },
				{ device: 'gpu-9', model: null, seconds: 60, busy_share: 1.2 }
			]
		}
	],
	members: [
		{ member_id: 'm-1', email: 'maria@example.test', kind: 'agent', key: 'k-2', key_label: 'ci runner', seconds: 7200, cost: 0, jobs: 3 },
		{ member_id: 'm-1', email: 'maria@example.test', kind: 'agent', key: 'default', key_label: '', seconds: 600, cost: 0, jobs: 2 },
		{ member_id: 'm-1', email: 'maria@example.test', kind: 'agent', key: null, key_label: null, seconds: 300, cost: 0, jobs: 1 },
		{ member_id: 'm-2', email: null, kind: 'person', seconds: 60, cost: 0, jobs: 1 },
		{ member_id: null, email: null, kind: null, seconds: 5, cost: 0, jobs: 1 }
	]
};

describe('the team view of the host page', () => {
	it('lists every card of every node with its run time and the busy share as served', () => {
		const rows = cardRows(usage)!;
		expect(rows.map((r) => r.key)).toEqual(['lab-h100/gpu-0', 'lab-h100/gpu-1', 'lab-h100/gpu-9']);
		expect(rows[0]).toMatchObject({ node: 'lab-h100', model: 'NVIDIA H100 80GB HBM3', seconds: 7200, busy: 0.0119 });
		expect(rows[1]!.busy).toBe(0);
		expect(rows[2]).toMatchObject({ model: 'A card it no longer reports', busy: 1.2 });
	});

	it('reads no card table when the nodes could not be read or no window was asked', () => {
		expect(cardRows({ ...usage, nodes: null })).toBeNull();
		expect(cardRows({ ...usage, nodes: undefined })).toBeNull();
		expect(cardRows(null)).toBeNull();
	});

	it('keeps a busy share the API could not give as unknown', () => {
		const rows = cardRows({ ...usage, nodes: [{ node: 'lab', seconds: 1, gpus: [{ device: 'gpu-0', model: 'X', seconds: 1, busy_share: null }] }] })!;
		expect(rows[0]!.busy).toBeNull();
	});

	it('names each member by email, a page apart from their agent, and says who it cannot name without saying they left', () => {
		expect(memberRows(usage).map((m) => [m.who, m.how, m.jobs])).toEqual([
			['maria@example.test', 'Their agent, key ci runner', 3],
			['maria@example.test', 'Their agent, a key with no label', 2],
			['maria@example.test', 'Their agent', 1],
			['Someone not named', 'On a page', 1],
			['Not recorded', '—', 1]
		]);
		expect(memberRows(null)).toEqual([]);
	});

	it('tells the period an answer was read for from its window, whether a load or a reread brought it', () => {
		expect(periodRead(usage)).toBe('week');
		expect(periodRead({ ...usage, window_seconds: 86_402.5 })).toBe('day');
		expect(periodRead({ ...usage, window_seconds: 30 * 86_400 + 3 })).toBe('month');
		expect(periodRead({ ...usage, window_seconds: null })).toBeNull();
		expect(periodRead(null)).toBeNull();
	});

	it('asks the window back from now, a week unless another period is chosen', () => {
		const now = Date.parse('2026-11-10T00:00:00Z');
		expect(periodOf(undefined)).toBe('week');
		expect(periodOf('day')).toBe('day');
		expect(periodOf('year')).toBe('week');
		expect(fromFor('week', now)).toBe('2026-11-03T00:00:00.000Z');
		expect(fromFor('day', now)).toBe('2026-11-09T00:00:00.000Z');
		expect(fromFor('month', now)).toBe('2026-10-11T00:00:00.000Z');
	});
});
