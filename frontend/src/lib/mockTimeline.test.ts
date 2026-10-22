import { describe, expect, it } from 'vitest';
import type { HubMessages, WorkloadPhase } from './apiTypes';
import { buildScript, createRunner } from './mockTimeline';
import { MOCK_TENANT_ID } from './mockFixtures';

type Sent = { [K in keyof HubMessages]: { name: K; message: HubMessages[K] } }[keyof HubMessages];

function replay(): Sent[] {
	const sent: Sent[] = [];
	const runner = createRunner(MOCK_TENANT_ID, (name, message) => sent.push({ name, message } as Sent));
	for (const step of buildScript(Date.UTC(2026, 9, 20, 10))) runner.deliver(step);
	return sent;
}

describe('the mock timeline', () => {
	it('is in time order', () => {
		const steps = buildScript(0);
		expect(steps.map((s) => s.at)).toEqual([...steps.map((s) => s.at)].sort((a, b) => a - b));
	});

	it('admits the machine before anything is placed on it, and holds the card only after the job ends', () => {
		const sent = replay();
		const firstUp = sent.findIndex((s) => s.name === 'MachineStateChanged' && s.message.machine.state === 'up');
		const firstWork = sent.findIndex((s) => s.name === 'WorkloadPhaseChanged');
		const hostEnd = sent.findIndex((s) => s.name === 'WorkloadPhaseChanged' && s.message.role === 'host' && s.message.workload.phase === 'ended');
		const hold = sent.findIndex((s) => s.name === 'MachineStateChanged' && s.message.machine.devices?.[0]?.availability?.state === 'busy');
		expect(firstUp).toBeGreaterThanOrEqual(0);
		expect(firstUp).toBeLessThan(firstWork);
		expect(hold).toBeGreaterThan(hostEnd);
	});

	it('walks the host job and the client order through the phases in order', () => {
		const sent = replay();
		const phases = (role: 'host' | 'client'): WorkloadPhase[] =>
			sent.flatMap((s) => (s.name === 'WorkloadPhaseChanged' && s.message.role === role ? [s.message.workload.phase] : []));
		expect(phases('host')).toEqual(['queued', 'pulling', 'pulling', 'pulling', 'running', 'ended']);
		expect(phases('client')).toEqual(['queued', 'pulling', 'pulling', 'running', 'ended']);
	});

	it('ticks usage up while the job runs and closes it at the end', () => {
		const sent = replay();
		const host = sent.flatMap((s) => (s.name === 'UsageUpdated' && s.message.role === 'host' ? [s.message.job] : []));
		const seconds = host.map((j) => j.seconds);
		expect(seconds).toEqual([...seconds].sort((a, b) => a - b));
		expect(host.at(-1)).toMatchObject({ running: false, seconds: 30 });
		expect(host.every((j) => j.currency === 'GBP' && j.peer === 'host-a1')).toBe(true);
	});

	it('never tells the client which machine or device ran its order', () => {
		const sent = replay();
		for (const s of sent) {
			if (s.name === 'WorkloadPhaseChanged' && s.message.role === 'client') {
				expect(s.message.workload).not.toHaveProperty('peer');
				expect(s.message.workload).not.toHaveProperty('device');
				expect(s.message.workload).not.toHaveProperty('holder');
			}
			if (s.name === 'UsageUpdated' && s.message.role === 'client') expect(s.message.job.peer).toBeNull();
		}
	});
});
