import { describe, expect, it } from 'vitest';
import type { Order } from './apiTypes';
import { applyEnvelope, EMPTY_LIVE, foldNodeWorkloads, foldOrders, type LiveState } from './liveFold';
import { MOCK_NODE } from './mockFixtures';
import { buildTimeline } from './mockTimeline';
import { createSseParser, formatSseFrame, toEnvelope } from './sse';

const T0 = Date.UTC(2026, 9, 20, 10);

function statesAlong(): LiveState[] {
	const out: LiveState[] = [];
	let s = EMPTY_LIVE;
	for (const { event } of buildTimeline(T0)) {
		s = applyEnvelope(s, event);
		out.push(s);
	}
	return out;
}

describe('the mock timeline', () => {
	it('is in time order with rising ids', () => {
		const steps = buildTimeline(0);
		expect(steps.map((s) => s.at)).toEqual([...steps.map((s) => s.at)].sort((a, b) => a - b));
		expect(steps.map((s) => s.event.id)).toEqual(steps.map((_, i) => String(i + 1)));
	});

	it('survives the wire: every event comes back from its SSE frame unchanged', () => {
		const events = buildTimeline(T0).map((s) => s.event);
		const parser = createSseParser();
		const wire = events.map(formatSseFrame).join('');
		const back = [...parser.push(wire.slice(0, 101)), ...parser.push(wire.slice(101))].map(toEnvelope);
		expect(back).toEqual(events);
	});

	it('brings the node up before anything is placed on it', () => {
		const events = buildTimeline(T0).map((s) => s.event);
		const up = events.findIndex((e) => e.type === 'NodeStateChanged' && e.data.state === 'up');
		const placed = events.findIndex((e) => e.type === 'JobPlaced');
		expect(up).toBeGreaterThanOrEqual(0);
		expect(up).toBeLessThan(placed);
	});

	it('walks the own order and the workload on the node through the phases in order', () => {
		const states = statesAlong();
		const own = (s: LiveState) => foldOrders([] as Order[], s.facts).find((o) => o.order === 'o-8001')?.phase;
		const onNode = (s: LiveState) => foldNodeWorkloads([], s.facts, MOCK_NODE).find((w) => w.order === 'o-7001')?.phase;
		const dedupe = <T>(xs: T[]) => xs.filter((x, i) => x !== undefined && x !== xs[i - 1]);
		expect(dedupe(states.map(own))).toEqual(['queued', 'pulling', 'running', 'ended']);
		expect(dedupe(states.map(onNode))).toEqual(['pulling', 'running', 'ended']);
	});

	it('never names the node or device of the account own order', () => {
		const last = statesAlong().at(-1)!;
		for (const fact of last.facts.filter((f) => f.correlationid === 'c-8001')) {
			expect(fact.data).not.toHaveProperty('peer');
			expect(fact.data).not.toHaveProperty('device');
		}
	});
});
