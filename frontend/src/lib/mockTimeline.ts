import type { CloudEventEnvelope, Receipt } from './apiTypes';
import { MOCK_CLOUD, MOCK_CURRENCY, MOCK_NODE, mockSizePrice } from './mockFixtures';

export interface TimedEvent {
	at: number;
	event: CloudEventEnvelope;
}

const S = 1000;

const ON_NODE = { order: 'o-7001', job: 'j-7001', holder: '52d04e1b', size: 'large', image: 'ghcr.io/example/train:latest' };
const OWN = { order: 'o-8001', job: 'j-8001', size: 'medium', image: 'ghcr.io/example/infer:latest' };

const ON_NODE_RUN = { queued: 5, placed: 8, pulling: 10, pulled: 13, started: 15, finished: 45 };
const OWN_RUN = { queued: 6, placed: 11, pulling: 14, started: 18, finished: 40 };
const NODE_UP = 3;

function receipt(size: string): Receipt {
	return { size, price_per_second: mockSizePrice(size), currency: MOCK_CURRENCY };
}

type Step = { at: number; type: string; data: Record<string, unknown>; correlationid?: string };

export function buildTimeline(t0: number): TimedEvent[] {
	const fact = (s: number, type: string, data: Record<string, unknown>, correlationid?: string): Step => ({ at: s * S, type, data, correlationid });
	const steps: Step[] = [
		fact(NODE_UP, 'NodeStateChanged', { node: MOCK_NODE, state: 'up' }),
		fact(ON_NODE_RUN.queued, 'JobQueued', { order: ON_NODE.order, cloud: MOCK_CLOUD, size: ON_NODE.size, image: ON_NODE.image, deadline_seconds: 7200, attempt: 1, receipt: receipt(ON_NODE.size), holder: ON_NODE.holder }, 'c-7001'),
		fact(ON_NODE_RUN.placed, 'JobPlaced', { job: ON_NODE.order, cloud: MOCK_CLOUD, peer: MOCK_NODE, device: 'gpu-0', receipt: receipt(ON_NODE.size) }, 'c-7001'),
		fact(ON_NODE_RUN.pulling, 'ImagePulling', { image: ON_NODE.image, cloud: MOCK_CLOUD, peer: MOCK_NODE, progress_pct: 40 }, 'c-7001'),
		fact(ON_NODE_RUN.pulled, 'ImagePulled', { image: ON_NODE.image, cloud: MOCK_CLOUD, peer: MOCK_NODE }, 'c-7001'),
		fact(ON_NODE_RUN.started, 'JobStarted', { job: ON_NODE.job, order: ON_NODE.order, cloud: MOCK_CLOUD, peer: MOCK_NODE, device: 'gpu-0', holder: ON_NODE.holder, image: ON_NODE.image, receipt: receipt(ON_NODE.size) }, 'c-7001'),
		fact(ON_NODE_RUN.finished, 'JobFinished', { job: ON_NODE.job, cloud: MOCK_CLOUD, peer: MOCK_NODE, exit_code: 0 }, 'c-7001'),
		fact(OWN_RUN.queued, 'JobQueued', { order: OWN.order, cloud: MOCK_CLOUD, size: OWN.size, image: OWN.image, deadline_seconds: 3600, attempt: 1, receipt: receipt(OWN.size) }, 'c-8001'),
		fact(OWN_RUN.placed, 'JobPlaced', { job: OWN.order, cloud: MOCK_CLOUD, receipt: receipt(OWN.size) }, 'c-8001'),
		fact(OWN_RUN.pulling, 'ImagePulling', { image: OWN.image, cloud: MOCK_CLOUD, progress_pct: 70 }, 'c-8001'),
		fact(OWN_RUN.started, 'JobStarted', { job: OWN.job, order: OWN.order, cloud: MOCK_CLOUD, image: OWN.image, receipt: receipt(OWN.size) }, 'c-8001'),
		fact(OWN_RUN.finished, 'JobFinished', { job: OWN.job, cloud: MOCK_CLOUD, exit_code: 0 }, 'c-8001')
	];
	return steps
		.map((step, i) => ({ step, i }))
		.sort((a, b) => a.step.at - b.step.at || a.i - b.i)
		.map(({ step }, n) => {
			const event: CloudEventEnvelope = { id: String(n + 1), type: step.type, time: new Date(t0 + step.at).toISOString(), source: MOCK_CLOUD, data: step.data };
			if (step.correlationid) event.correlationid = step.correlationid;
			return { at: step.at, event };
		});
}
