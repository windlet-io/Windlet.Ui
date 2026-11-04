import type { CloudEventEnvelope, Receipt } from './apiTypes';
import { MOCK_CLOUD, MOCK_CURRENCY, MOCK_NODE, MOCK_SIZES, mockSizePrice } from './mockFixtures';

export interface TimedEvent {
	at: number;
	event: CloudEventEnvelope;
}

const S = 1000;

const DEVICE = 'gpu-0';

const OWN = { order: 'o-8001', size: 'medium', image: 'ghcr.io/example/infer:latest', deadline_seconds: 3600 };
const OWN_RUN = { queued: 6, placed: 8, pulling: 9, pulled: 13, started: 14, finished: 40 };
const ON_LOST = { order: 'o-8002', size: 'small', image: 'ghcr.io/example/notebook:latest', deadline_seconds: 7200 };
const ON_LOST_RUN = { queued: 44, placed: 46, pulling: 47, pulled: 50, started: 51 };
const NODE_UP = 3;

export const MOCK_OWN_HOLDS = { size: OWN.size, from: OWN_RUN.placed * S, until: OWN_RUN.finished * S };
const NODE_LOST = 70;

function receipt(size: string): Receipt {
	return { size, price_per_second: mockSizePrice(size), currency: MOCK_CURRENCY };
}

type Step = { at: number; type: string; data: Record<string, unknown>; correlationid?: string };

type OwnOrder = { order: string; size: string; image: string; deadline_seconds: number };

function metered(o: OwnOrder, seconds: number, cause: 'job' | 'node'): Record<string, unknown> {
	const billed = cause === 'node' ? 0 : seconds;
	return { order: o.order, seconds, billed_seconds: billed, cost: Math.round(billed * mockSizePrice(o.size) * 1_000_000) / 1_000_000, currency: MOCK_CURRENCY, cause };
}

function placedAndStarted(o: OwnOrder, at: { queued: number; placed: number; pulling: number; pulled: number; started: number }): Step[] {
	const job = o.order;
	const fact = (s: number, type: string, data: Record<string, unknown>): Step => ({ at: s * S, type, data, correlationid: o.order });
	return [
		fact(at.queued, 'JobQueued', { order: o.order, cloud: MOCK_CLOUD, size: o.size, image: o.image, deadline_seconds: o.deadline_seconds, attempt: 1, receipt: receipt(o.size) }),
		fact(at.placed, 'JobPlaced', {
			job,
			order: o.order,
			peer: MOCK_NODE,
			device: DEVICE,
			image: o.image,
			args: [],
			memory_bytes: MOCK_SIZES.find((size) => size.name === o.size)?.memory_bytes ?? 0,
			size: o.size,
			deadline_seconds: o.deadline_seconds,
			receipt: receipt(o.size)
		}),
		fact(at.pulling, 'ImagePulling', { job, peer: MOCK_NODE, image: o.image, progress_pct: 0 }),
		fact(at.pulled, 'ImagePulled', { job, peer: MOCK_NODE, image: o.image }),
		fact(at.started, 'JobStarted', { job, order: o.order, peer: MOCK_NODE, device: DEVICE, image: o.image })
	];
}

export function buildTimeline(t0: number): TimedEvent[] {
	const steps: Step[] = [
		{ at: NODE_UP * S, type: 'NodeStateChanged', data: { node: MOCK_NODE, state: 'up' } },
		...placedAndStarted(OWN, OWN_RUN),
		{ at: OWN_RUN.finished * S, type: 'JobFinished', data: { job: OWN.order, order: OWN.order, peer: MOCK_NODE, exit_code: 0 }, correlationid: OWN.order },
		{ at: OWN_RUN.finished * S, type: 'RunMetered', data: metered(OWN, OWN_RUN.finished - OWN_RUN.started, 'job'), correlationid: OWN.order },
		...placedAndStarted(ON_LOST, ON_LOST_RUN),
		{ at: NODE_LOST * S, type: 'NodeStateChanged', data: { node: MOCK_NODE, state: 'lost' } },
		{
			at: NODE_LOST * S,
			type: 'JobFailed',
			data: { job: ON_LOST.order, order: ON_LOST.order, peer: MOCK_NODE, reason: 'the node that ran it was lost' },
			correlationid: ON_LOST.order
		},
		{ at: NODE_LOST * S, type: 'RunMetered', data: metered(ON_LOST, NODE_LOST - ON_LOST_RUN.started, 'node'), correlationid: ON_LOST.order }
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
