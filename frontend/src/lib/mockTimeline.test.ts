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

	it("walks the account's own order through the phases in order, on its node as on its orders", () => {
		const states = statesAlong();
		const own = (s: LiveState) => foldOrders([] as Order[], s.facts).find((o) => o.order === 'o-8001')?.phase;
		const onNode = (s: LiveState) => foldNodeWorkloads([], s.facts, MOCK_NODE).find((w) => w.order === 'o-8001');
		const dedupe = <T>(xs: T[]) => xs.filter((x, i) => x !== undefined && x !== xs[i - 1]);
		expect(dedupe(states.map(own))).toEqual(['queued', 'pulling', 'running', 'ended']);
		expect(dedupe(states.map((s) => onNode(s)?.phase))).toEqual(['pulling', 'running', 'ended']);
		expect(onNode(states.at(-1)!)).toMatchObject({ holder: 'self', device: 'gpu-0', outcome: 'finished' });
	});

	it('loses the node with NodeStateChanged, then fails the order on it with a reason, as the platform tells a node loss', () => {
		const events = buildTimeline(T0).map((s) => s.event);
		const lost = events.findIndex((e) => e.type === 'NodeStateChanged' && e.data.state === 'lost');
		const failed = events.findIndex((e) => e.type === 'JobFailed');
		expect(lost).toBeGreaterThan(0);
		expect(failed).toBe(lost + 1);
		expect(events[lost]?.data).toEqual({ node: MOCK_NODE, state: 'lost' });
		const states = statesAlong();
		const second = (s: LiveState) => foldOrders([] as Order[], s.facts).find((o) => o.order === 'o-8002');
		expect(second(states[lost]!)?.phase).toBe('running');
		expect(second(states[failed]!)).toMatchObject({ phase: 'ended', outcome: 'failed', reason: 'the node that ran it was lost' });
		expect(states.at(-1)!.nodes[MOCK_NODE]?.state).toBe('lost');
		expect(events.some((e) => e.type === 'PeerLost')).toBe(false);
	});

	it("carries only the account's own orders' facts, as the person's stream does", () => {
		const facts = statesAlong().at(-1)!.facts;
		expect(facts.length).toBeGreaterThan(0);
		for (const fact of facts) {
			expect(fact.data).not.toHaveProperty('holder');
			expect(fact.correlationid).toMatch(/^o-8\d{3}$/);
		}
	});

	it("names the node and device of the account's own order where the platform's facts do", () => {
		const facts = statesAlong()
			.at(-1)!
			.facts.filter((f) => f.correlationid === 'o-8001');
		for (const type of ['JobPlaced', 'JobStarted']) expect(facts.find((f) => f.type === type)?.data).toMatchObject({ peer: MOCK_NODE, device: 'gpu-0' });
		for (const type of ['ImagePulling', 'ImagePulled', 'JobFinished']) expect(facts.find((f) => f.type === type)?.data).toMatchObject({ peer: MOCK_NODE });
	});
});
