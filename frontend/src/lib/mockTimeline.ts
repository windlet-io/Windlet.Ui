import type { BestFact, HubMessages, Receipt } from './apiTypes';
import { foldWorkloads } from './phases';
import { MOCK_CLOUD, MOCK_CURRENCY, MOCK_NODE, mockSizePrice } from './mockFixtures';

export interface TimedFact {
	at: number;
	fact: BestFact;
}

export type Deliver = <K extends keyof HubMessages>(name: K, message: HubMessages[K]) => void;

const S = 1000;

const ON_NODE = { order: 'o-7001', job: 'j-7001', holder: 'c-52d0', size: 'large', image: 'ghcr.io/example/train:latest' };
const OWN = { order: 'o-8001', job: 'j-8001', size: 'medium', image: 'ghcr.io/example/infer:latest' };

const ON_NODE_RUN = { queued: 5, placed: 8, pulling: 10, pulled: 13, started: 15, finished: 45 };
const OWN_RUN = { queued: 6, placed: 11, pulling: 14, started: 18, finished: 40 };
const NODE_UP = 3;

function receipt(size: string): Receipt {
	return { size, price_per_second: mockSizePrice(size), currency: MOCK_CURRENCY };
}

export function buildTimeline(t0: number): TimedFact[] {
	const fact = (s: number, type: string, data: Record<string, unknown>, correlationid?: string): TimedFact => ({
		at: s * S,
		fact: { type, time: new Date(t0 + s * S).toISOString(), correlationid, data }
	});
	const steps: TimedFact[] = [
		fact(NODE_UP, 'NodeStateChanged', { node: MOCK_NODE, state: 'up' }),
		fact(ON_NODE_RUN.queued, 'JobQueued', { job: ON_NODE.order, cloud: MOCK_CLOUD, image: ON_NODE.image, size: ON_NODE.size, holder: ON_NODE.holder, attempt: 1, waiting: false, deadline_seconds: 7200 }, 'c-7001'),
		fact(ON_NODE_RUN.placed, 'JobPlaced', { job: ON_NODE.order, cloud: MOCK_CLOUD, peer: MOCK_NODE, device: 'gpu-0', receipt: receipt(ON_NODE.size) }, 'c-7001'),
		fact(ON_NODE_RUN.pulling, 'ImagePulling', { image: ON_NODE.image, cloud: MOCK_CLOUD, peer: MOCK_NODE, progress_pct: 40 }, 'c-7001'),
		fact(ON_NODE_RUN.pulled, 'ImagePulled', { image: ON_NODE.image, cloud: MOCK_CLOUD, peer: MOCK_NODE }, 'c-7001'),
		fact(ON_NODE_RUN.started, 'JobStarted', { job: ON_NODE.job, order: ON_NODE.order, cloud: MOCK_CLOUD, peer: MOCK_NODE, device: 'gpu-0', holder: ON_NODE.holder, image: ON_NODE.image, receipt: receipt(ON_NODE.size) }, 'c-7001'),
		fact(ON_NODE_RUN.finished, 'JobFinished', { job: ON_NODE.job, cloud: MOCK_CLOUD, peer: MOCK_NODE, exit_code: 0 }, 'c-7001'),
		fact(OWN_RUN.queued, 'JobQueued', { job: OWN.order, cloud: MOCK_CLOUD, image: OWN.image, size: OWN.size, attempt: 1, waiting: true, deadline_seconds: 3600 }, 'c-8001'),
		fact(OWN_RUN.placed, 'JobPlaced', { job: OWN.order, cloud: MOCK_CLOUD, receipt: receipt(OWN.size) }, 'c-8001'),
		fact(OWN_RUN.pulling, 'ImagePulling', { image: OWN.image, cloud: MOCK_CLOUD, progress_pct: 70 }, 'c-8001'),
		fact(OWN_RUN.started, 'JobStarted', { job: OWN.job, order: OWN.order, cloud: MOCK_CLOUD, image: OWN.image, receipt: receipt(OWN.size) }, 'c-8001'),
		fact(OWN_RUN.finished, 'JobFinished', { job: OWN.job, cloud: MOCK_CLOUD, exit_code: 0 }, 'c-8001')
	];
	return steps.map((step, i) => ({ step, i })).sort((a, b) => a.step.at - b.step.at || a.i - b.i).map(({ step }) => step);
}

export interface TimelineRunner {
	deliver(step: TimedFact): void;
}

export function createRunner(accountId: string, send: Deliver): TimelineRunner {
	const facts: BestFact[] = [];
	const orderOf = new Map<string, string>();
	return {
		deliver({ fact }: TimedFact) {
			if (fact.type === 'NodeStateChanged') {
				const { node, state } = fact.data as { node: string; state: 'registered' | 'up' | 'lost' };
				send('NodeStateChanged', { accountId, node: { name: node, state, at: fact.time } });
				return;
			}
			if (fact.type === 'JobQueued' && fact.correlationid && typeof fact.data.job === 'string') orderOf.set(fact.correlationid, fact.data.job);
			facts.push(fact);
			const order = fact.correlationid ? orderOf.get(fact.correlationid) : undefined;
			const row = foldWorkloads(facts).find((w) => w.order === order);
			if (row) send('WorkloadPhaseChanged', { accountId, workload: row });
		}
	};
}

export function startMockTimeline(accountId: string, send: Deliver): () => void {
	const t0 = Date.now();
	const runner = createRunner(accountId, send);
	const timers = buildTimeline(t0).map((step) => setTimeout(() => runner.deliver(step), Math.max(0, t0 + step.at - Date.now())));
	return () => timers.forEach(clearTimeout);
}
