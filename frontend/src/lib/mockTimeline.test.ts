import { describe, expect, it } from 'vitest';
import type { HubMessages, WorkloadPhase } from './apiTypes';
import { buildTimeline, createRunner } from './mockTimeline';
import { MOCK_ACCOUNT_ID } from './mockFixtures';

type Sent = { [K in keyof HubMessages]: { name: K; message: HubMessages[K] } }[keyof HubMessages];

function replay(): Sent[] {
	const sent: Sent[] = [];
	const runner = createRunner(MOCK_ACCOUNT_ID, (name, message) => sent.push({ name, message } as Sent));
	for (const step of buildTimeline(Date.UTC(2026, 9, 20, 10))) runner.deliver(step);
	return sent;
}

describe('the mock timeline', () => {
	it('is in time order', () => {
		const steps = buildTimeline(0);
		expect(steps.map((s) => s.at)).toEqual([...steps.map((s) => s.at)].sort((a, b) => a - b));
	});

	it('brings the node up before anything is placed on it', () => {
		const sent = replay();
		const up = sent.findIndex((s) => s.name === 'NodeStateChanged' && s.message.node.state === 'up');
		const work = sent.findIndex((s) => s.name === 'WorkloadPhaseChanged');
		expect(up).toBeGreaterThanOrEqual(0);
		expect(up).toBeLessThan(work);
	});

	it('walks the workload on the node and the own order through the phases in order', () => {
		const sent = replay();
		const phases = (own: boolean): WorkloadPhase[] =>
			sent.flatMap((s) => (s.name === 'WorkloadPhaseChanged' && (s.message.workload.holder === null) === own ? [s.message.workload.phase] : []));
		expect(phases(false)).toEqual(['queued', 'pulling', 'pulling', 'pulling', 'running', 'ended']);
		expect(phases(true)).toEqual(['queued', 'pulling', 'pulling', 'running', 'ended']);
	});

	it('never names the node or device of the account own order', () => {
		for (const s of replay()) {
			if (s.name === 'WorkloadPhaseChanged' && s.message.workload.holder === null) {
				expect(s.message.workload.node).toBeNull();
				expect(s.message.workload.device).toBeNull();
			}
		}
	});
});
