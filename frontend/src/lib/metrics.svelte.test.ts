import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobLogs } from './apiTypes';
import { OwnFetchError } from './fetchOwn';

const answers = vi.hoisted(() => ({ queue: [] as (() => Promise<unknown>)[], asked: [] as string[] }));

vi.mock('./fetchOwn', async (orig) => ({
	...(await orig<typeof import('./fetchOwn')>()),
	fetchOwn: (path: string) => {
		answers.asked.push(path);
		const next = answers.queue.shift();
		return next ? next() : Promise.reject(new Error('no answer queued'));
	}
}));
vi.mock('./state/session.svelte', () => ({ recheckSession: () => Promise.resolve() }));

const { OrderMetrics } = await import('./metrics.svelte');
const { METRICS_PREFIX } = await import('./metrics');

const PATH = '/accounts/me/orders/o-1/logs';
const page = (lines: JobLogs['lines'], complete: boolean): JobLogs => ({ order: 'o-1', lines, next: lines.at(-1)?.seq ?? -1, complete, dropped_bytes: 0, kept_until: null });
const metric = (seq: number, step: number) => ({ seq, stream: 'out' as const, at: '2026-11-09T10:00:00Z', text: `${METRICS_PREFIX}{"step":${step},"loss":1}\n` });

beforeEach(() => {
	answers.queue.length = 0;
	answers.asked.length = 0;
});

describe("an order's metrics", () => {
	it('resume reading where they stopped once asked again, and do nothing while they still follow', async () => {
		const metrics = new OrderMetrics(() => PATH);
		answers.queue.push(() => Promise.reject(new OwnFetchError(401, 'Sign in.')));
		await metrics.logs.start();
		expect(metrics.logs.stopped).toBe(true);

		answers.queue.push(() => Promise.resolve(page([metric(0, 10)], false)));
		await metrics.resume(undefined);
		expect(metrics.logs.stopped).toBe(false);
		expect(metrics.read.points.map((p) => p.step)).toEqual([10]);

		await metrics.resume(undefined);
		expect(answers.asked).toHaveLength(2);
	});
});
