import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobLogs } from './apiTypes';
import { OwnFetchError } from './fetchOwn';

const answers = vi.hoisted(() => ({ queue: [] as (() => Promise<unknown>)[], kept: [] as (() => Promise<unknown>)[], asked: [] as string[] }));

vi.mock('./fetchOwn', async (orig) => ({
	...(await orig<typeof import('./fetchOwn')>()),
	fetchOwn: (path: string) => {
		if (path.startsWith(TRAINING)) {
			answers.asked.push(path);
			const next = answers.kept.shift();
			return next ? next() : Promise.resolve({ order: 'o-1', lines: [], next: -1, complete: true, dropped_bytes: 0, kept_until: null });
		}
		answers.asked.push(path);
		const next = answers.queue.shift();
		return next ? next() : Promise.reject(new Error('no answer queued'));
	}
}));
vi.mock('./state/session.svelte', () => ({ recheckSession: () => Promise.resolve() }));

const { OrderMetrics } = await import('./metrics.svelte');
const { METRICS_PREFIX } = await import('./metrics');

const PATH = '/accounts/me/orders/o-1/logs';
const TRAINING = '/accounts/me/orders/o-1/training';
const page = (lines: JobLogs['lines'], complete: boolean): JobLogs => ({ order: 'o-1', lines, next: lines.at(-1)?.seq ?? -1, complete, dropped_bytes: 0, kept_until: null });
const kept = page;
const metric = (seq: number, step: number, loss = 1) => ({ seq, stream: 'out' as const, at: '2026-11-09T10:00:00Z', text: `${METRICS_PREFIX}{"step":${step},"loss":${loss}}\n` });
const logsAsked = () => answers.asked.filter((p) => p.startsWith(PATH));

beforeEach(() => {
	answers.queue.length = 0;
	answers.kept.length = 0;
	answers.asked.length = 0;
});

describe("an order's metrics", () => {
	it('resume reading where they stopped once asked again, and do nothing while they still follow', async () => {
		const metrics = new OrderMetrics(() => PATH, () => TRAINING);
		answers.queue.push(() => Promise.reject(new OwnFetchError(401, 'Sign in.')));
		await metrics.logs.start();
		expect(metrics.logs.stopped).toBe(true);

		answers.queue.push(() => Promise.resolve(page([metric(0, 10)], false)));
		await metrics.resume(undefined);
		expect(metrics.logs.stopped).toBe(false);
		expect(metrics.read.points.map((p) => p.step)).toEqual([10]);

		await metrics.resume(undefined);
		expect(logsAsked()).toHaveLength(2);
	});

	it('chart the training kept past the logs, page by page, one point a step with what the logs still hold', async () => {
		const metrics = new OrderMetrics(() => PATH, () => TRAINING);
		answers.kept.push(() => Promise.resolve(kept([metric(0, 10), metric(4, 20)], false)), () => Promise.resolve(kept([metric(9, 30, 0.5)], true)));
		answers.queue.push(() => Promise.reject(new OwnFetchError(401, 'Sign in.')));
		await metrics.logs.start();
		answers.queue.push(() => Promise.resolve(page([metric(9, 30, 0.5)], true)));
		await metrics.resume(undefined);
		await vi.waitFor(() => expect(metrics.read.points.map((p) => [p.step, p.values.loss])).toEqual([[10, 1], [20, 1], [30, 0.5]]));
		expect(answers.asked.filter((p) => p.startsWith(TRAINING))).toEqual([`${TRAINING}?after=-1&limit=2000`, `${TRAINING}?after=4&limit=2000`]);

		await metrics.resume(undefined);
		expect(answers.asked.filter((p) => p.startsWith(TRAINING))).toHaveLength(2);
	});

	it('say until when the training is kept, asked again while the order is not yet placed, and not for a run none of it was kept of', async () => {
		const answer = (lines: JobLogs['lines'], complete: boolean, kept_until: string | null) => () => Promise.resolve({ ...page(lines, complete), kept_until });
		const until = '2027-12-02T10:00:00Z';
		const following = async () => {
			const metrics = new OrderMetrics(() => PATH, () => TRAINING);
			answers.queue.push(() => Promise.resolve(page([], true)));
			await metrics.logs.start();
			return metrics;
		};

		const queued = await following();
		answers.kept.push(answer([], false, null), answer([], false, until));
		await queued.resume(undefined);
		await vi.waitFor(() => expect(answers.kept).toHaveLength(1));
		await new Promise((r) => setTimeout(r));
		expect(queued.keptUntil).toBeNull();
		await queued.resume(undefined);
		await vi.waitFor(() => expect(queued.keptUntil).toBe(until));

		const before = await following();
		answers.kept.push(answer([{ ...metric(3, 1), text: '' }], true, until));
		await before.resume(undefined);
		await new Promise((r) => setTimeout(r));
		expect(before.keptUntil).toBeNull();
	});

	it('stop reading the kept training once the page is left', async () => {
		const metrics = new OrderMetrics(() => PATH, () => TRAINING);
		let release: (value: JobLogs) => void = () => {};
		answers.kept.push(() => new Promise<JobLogs>((r) => (release = r)));
		answers.queue.push(() => Promise.resolve(page([], true)));
		const resumed = metrics.resume(undefined);
		await vi.waitFor(() => expect(answers.asked.filter((p) => p.startsWith(TRAINING))).toHaveLength(1));
		metrics.dispose();
		release(kept([metric(0, 10)], false));
		await resumed;
		await new Promise((r) => setTimeout(r, 0));
		expect(metrics.read.points).toEqual([]);
		expect(answers.asked.filter((p) => p.startsWith(TRAINING))).toHaveLength(1);
	});

	it('read the kept training again on the next resume when it could not be read', async () => {
		const metrics = new OrderMetrics(() => PATH, () => TRAINING);
		let answer: (value: JobLogs) => void = () => {};
		answers.kept.push(() => Promise.reject(new OwnFetchError(503, 'Try again.')), () => new Promise<JobLogs>((r) => (answer = r)));
		answers.queue.push(() => Promise.resolve(page([], true)), () => Promise.resolve(page([], true)));
		await metrics.resume(undefined);
		await vi.waitFor(() => expect(answers.asked.filter((p) => p.startsWith(TRAINING))).toHaveLength(1));
		await new Promise((r) => setTimeout(r, 0));
		expect(metrics.keptError).toBe('Try again.');
		await metrics.resume(undefined);
		expect(metrics.keptError).toBe('Try again.');
		answer(kept([metric(2, 5)], true));
		await vi.waitFor(() => expect(metrics.read.points.map((p) => p.step)).toEqual([5]));
		expect(metrics.keptError).toBe('');
	});
});
