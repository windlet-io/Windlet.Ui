import type { BestFact, Device, HostUsageJob, HubMessages, MachineStateChangedMessage, Receipt, UsageJob } from './apiTypes';
import { foldWorkloads } from './phases';
import { MOCK_CLOUD, MOCK_CURRENCY, MOCK_PEER, GIB, mockHostCpu, mockRtx5090, mockSizePrice } from './mockFixtures';

export type Role = 'host' | 'client';

export type Step =
	| { at: number; kind: 'fact'; role: Role; fact: BestFact }
	| { at: number; kind: 'machine'; machine: MachineStateChangedMessage['machine'] }
	| { at: number; kind: 'usage'; role: Role; job: HostUsageJob };

export type Deliver = <K extends keyof HubMessages>(name: K, message: HubMessages[K]) => void;

const S = 1000;

const HOST = { order: 'o-7001', job: 'j-7001', holder: 'c-52d0', size: 'large', image: 'ghcr.io/example/train:latest' };
const CLIENT = { order: 'o-8001', job: 'j-8001', size: 'medium', image: 'ghcr.io/example/infer:latest' };

const HOST_RUN = { queued: 5, placed: 8, pulling: 10, pulled: 13, started: 15, finished: 45 };
const CLIENT_RUN = { queued: 6, placed: 11, pulling: 14, started: 18, finished: 40 };
const TICK = 3;
const HOLD_AT = 50;

function receipt(size: string): Receipt {
	return { size, price_per_second: mockSizePrice(size), currency: MOCK_CURRENCY };
}

function devices(t0: number, phase: 'idle' | 'busy' | 'held'): Device[] {
	const gpu =
		phase === 'busy'
			? mockRtx5090({ memory: { total_bytes: 32 * GIB, free_bytes: 3 * GIB }, temperature_c: 71, power_w: 512, utilisation_pct: 97 })
			: phase === 'held'
				? mockRtx5090({ temperature_c: 44, power_w: 61, utilisation_pct: 12, availability: { state: 'busy', until: new Date(t0 + HOLD_AT * S + 2 * 3600 * S).toISOString(), reason: "the owner's own work this evening" } })
				: mockRtx5090();
	return [gpu, mockHostCpu()];
}

function usageJob(t0: number, run: { job: string; order: string; size: string; started: number }, upTo: number, running: boolean, peer: string | null): UsageJob {
	const price = mockSizePrice(run.size);
	const seconds = upTo - run.started;
	const from = new Date(t0 + run.started * S).toISOString();
	const to = new Date(t0 + upTo * S).toISOString();
	const cost = Math.round(seconds * price * 1e6) / 1e6;
	return {
		job: run.job,
		order: run.order,
		cloud: MOCK_CLOUD,
		peer,
		size: run.size,
		currency: MOCK_CURRENCY,
		started: from,
		ended: running ? null : to,
		running,
		end_inferred: false,
		seconds,
		factor: 1,
		cost,
		intervals: [{ from, to, seconds, price_per_second: price, factor: 1, cost }]
	};
}

export function buildScript(t0: number): Step[] {
	const at = (s: number) => new Date(t0 + s * S).toISOString();
	const fact = (role: Role, s: number, type: string, data: Record<string, unknown>, correlationid?: string): Step => ({
		at: s * S,
		kind: 'fact',
		role,
		fact: { type, time: at(s), correlationid, data }
	});
	const steps: Step[] = [
		{ at: 3 * S, kind: 'machine', machine: { cloud: MOCK_CLOUD, peer: MOCK_PEER, state: 'up', at: at(3), devices: devices(t0, 'idle') } },
		fact('host', HOST_RUN.queued, 'JobQueued', { job: HOST.order, cloud: MOCK_CLOUD, image: HOST.image, size: HOST.size, holder: HOST.holder, attempt: 1, waiting: false, deadline_seconds: 7200 }, 'c-7001'),
		fact('host', HOST_RUN.placed, 'JobPlaced', { job: HOST.order, cloud: MOCK_CLOUD, peer: MOCK_PEER, device: 'gpu-0', receipt: receipt(HOST.size) }, 'c-7001'),
		fact('host', HOST_RUN.pulling, 'ImagePulling', { image: HOST.image, cloud: MOCK_CLOUD, peer: MOCK_PEER, progress_pct: 40 }, 'c-7001'),
		fact('host', HOST_RUN.pulled, 'ImagePulled', { image: HOST.image, cloud: MOCK_CLOUD, peer: MOCK_PEER }, 'c-7001'),
		fact('host', HOST_RUN.started, 'JobStarted', { job: HOST.job, order: HOST.order, cloud: MOCK_CLOUD, peer: MOCK_PEER, device: 'gpu-0', holder: HOST.holder, image: HOST.image, receipt: receipt(HOST.size) }, 'c-7001'),
		{ at: HOST_RUN.started * S, kind: 'machine', machine: { cloud: MOCK_CLOUD, peer: MOCK_PEER, state: 'up', at: at(HOST_RUN.started), devices: devices(t0, 'busy') } },
		fact('host', HOST_RUN.finished, 'JobFinished', { job: HOST.job, cloud: MOCK_CLOUD, peer: MOCK_PEER, exit_code: 0 }, 'c-7001'),
		{ at: HOST_RUN.finished * S, kind: 'machine', machine: { cloud: MOCK_CLOUD, peer: MOCK_PEER, state: 'up', at: at(HOST_RUN.finished), devices: devices(t0, 'idle') } },
		{ at: HOLD_AT * S, kind: 'machine', machine: { cloud: MOCK_CLOUD, peer: MOCK_PEER, state: 'up', at: at(HOLD_AT), devices: devices(t0, 'held') } },
		fact('client', CLIENT_RUN.queued, 'JobQueued', { job: CLIENT.order, cloud: MOCK_CLOUD, image: CLIENT.image, size: CLIENT.size, attempt: 1, waiting: true, deadline_seconds: 3600 }, 'c-8001'),
		fact('client', CLIENT_RUN.placed, 'JobPlaced', { job: CLIENT.order, cloud: MOCK_CLOUD, receipt: receipt(CLIENT.size) }, 'c-8001'),
		fact('client', CLIENT_RUN.pulling, 'ImagePulling', { image: CLIENT.image, cloud: MOCK_CLOUD, progress_pct: 70 }, 'c-8001'),
		fact('client', CLIENT_RUN.started, 'JobStarted', { job: CLIENT.job, order: CLIENT.order, cloud: MOCK_CLOUD, image: CLIENT.image, receipt: receipt(CLIENT.size) }, 'c-8001'),
		fact('client', CLIENT_RUN.finished, 'JobFinished', { job: CLIENT.job, cloud: MOCK_CLOUD, exit_code: 0 }, 'c-8001')
	];
	const hostRun = { ...HOST, started: HOST_RUN.started };
	for (let s = HOST_RUN.started + TICK; s < HOST_RUN.finished; s += TICK) {
		steps.push({ at: s * S, kind: 'usage', role: 'host', job: { ...usageJob(t0, hostRun, s, true, MOCK_PEER), holder: HOST.holder } });
	}
	steps.push({ at: HOST_RUN.finished * S, kind: 'usage', role: 'host', job: { ...usageJob(t0, hostRun, HOST_RUN.finished, false, MOCK_PEER), holder: HOST.holder } });
	const clientRun = { ...CLIENT, started: CLIENT_RUN.started };
	for (let s = CLIENT_RUN.started + TICK; s < CLIENT_RUN.finished; s += TICK) {
		steps.push({ at: s * S, kind: 'usage', role: 'client', job: { ...usageJob(t0, clientRun, s, true, null), holder: null } });
	}
	steps.push({ at: CLIENT_RUN.finished * S, kind: 'usage', role: 'client', job: { ...usageJob(t0, clientRun, CLIENT_RUN.finished, false, null), holder: null } });
	return steps.map((step, i) => ({ step, i })).sort((a, b) => a.step.at - b.step.at || a.i - b.i).map(({ step }) => step);
}

export interface TimelineRunner {
	deliver(step: Step): void;
}

export function createRunner(tenantId: string, send: Deliver): TimelineRunner {
	const facts: Record<Role, BestFact[]> = { host: [], client: [] };
	const orderOf = new Map<string, string>();
	return {
		deliver(step: Step) {
			if (step.kind === 'machine') {
				send('MachineStateChanged', { tenantId, machine: step.machine });
				return;
			}
			if (step.kind === 'usage') {
				if (step.role === 'host') send('UsageUpdated', { tenantId, role: 'host', job: step.job });
				else {
					const { holder: _holder, ...job } = step.job;
					send('UsageUpdated', { tenantId, role: 'client', job });
				}
				return;
			}
			const { fact } = step;
			if (fact.type === 'JobQueued' && fact.correlationid && typeof fact.data.job === 'string') orderOf.set(fact.correlationid, fact.data.job);
			facts[step.role].push(fact);
			const order = fact.correlationid ? orderOf.get(fact.correlationid) : undefined;
			const row = foldWorkloads(facts[step.role]).find((w) => w.order === order);
			if (!row) return;
			if (step.role === 'host') send('WorkloadPhaseChanged', { tenantId, role: 'host', workload: row });
			else {
				const { peer: _p, device: _d, holder: _h, ...rest } = row;
				send('WorkloadPhaseChanged', { tenantId, role: 'client', workload: rest });
			}
		}
	};
}

export function startMockTimeline(tenantId: string, send: Deliver): () => void {
	const t0 = Date.now();
	const runner = createRunner(tenantId, send);
	const timers = buildScript(t0).map((step) => setTimeout(() => runner.deliver(step), Math.max(0, t0 + step.at - Date.now())));
	return () => timers.forEach(clearTimeout);
}
