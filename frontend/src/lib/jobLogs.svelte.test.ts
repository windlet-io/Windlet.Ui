import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobLogs } from './apiTypes';
import { OwnFetchError } from './fetchOwn';

const calls = vi.hoisted(() => ({ fetchOwn: [] as string[], recheck: 0 }));
const answers = vi.hoisted(() => ({ queue: [] as (() => Promise<unknown>)[] }));

vi.mock('./fetchOwn', async (orig) => ({
	...(await orig<typeof import('./fetchOwn')>()),
	fetchOwn: (path: string) => {
		calls.fetchOwn.push(path);
		const next = answers.queue.shift();
		return next ? next() : Promise.reject(new Error('no answer queued'));
	}
}));
vi.mock('./state/session.svelte', () => ({
	recheckSession: () => {
		calls.recheck += 1;
		return Promise.resolve();
	}
}));

const { LogsFollower } = await import('./jobLogs.svelte');

const PATH = '/accounts/me/orders/o-1/logs';
const TAIL = `${PATH}?from=end&limit=500`;
const FOLLOW = (after: number) => `${PATH}?after=${after}&limit=500&wait=20`;

const page = (seqs: number[], complete: boolean): JobLogs => ({
	order: 'o-1',
	lines: seqs.map((seq) => ({ seq, stream: 'out', at: '2026-10-25T09:00:00Z', text: `line ${seq}\n` })),
	next: seqs.at(-1) ?? -1,
	complete,
	dropped_bytes: 0,
	kept_until: null
});

const answer = (p: JobLogs) => () => Promise.resolve(p);
const refuse = (status: number, message: string) => () => Promise.reject(new OwnFetchError(status, message));

const follower = () => new LogsFollower(() => PATH, () => {}, () => Promise.resolve());

beforeEach(() => {
	calls.fetchOwn.length = 0;
	calls.recheck = 0;
	answers.queue.length = 0;
});

describe("an order's logs followed", () => {
	it('stop on a refused first read, saying why, and read the tail then follow when tried again', async () => {
		const logs = follower();
		answers.queue.push(refuse(404, 'Not found.'));
		await logs.start();
		expect([logs.stopped, logs.loading, logs.error]).toEqual([true, false, 'Not found.']);

		answers.queue.push(answer(page([0, 1], false)), answer(page([], true)));
		await logs.again();
		expect(calls.fetchOwn).toEqual([TAIL, TAIL, FOLLOW(1)]);
		expect([logs.stopped, logs.complete, logs.error]).toEqual([false, true, '']);
		expect(logs.lines.map((l) => l.seq)).toEqual([0, 1]);
	});

	it('stop on a refused follow and, tried again, resume from the last line read without reading the tail again', async () => {
		const logs = follower();
		answers.queue.push(answer(page([0, 1], false)), refuse(400, 'after is the seq of the last line read.'));
		await logs.start();
		expect(logs.stopped).toBe(true);

		answers.queue.push(answer(page([2], true)));
		await logs.again();
		expect(calls.fetchOwn).toEqual([TAIL, FOLLOW(1), FOLLOW(1)]);
		expect(logs.lines.map((l) => l.seq)).toEqual([0, 1, 2]);
		expect([logs.stopped, logs.complete]).toEqual([false, true]);
	});

	it('ask for the session again on a 401 and stop', async () => {
		const logs = follower();
		answers.queue.push(refuse(401, 'Sign in to see this.'));
		await logs.start();
		expect([calls.recheck, logs.stopped, logs.error]).toEqual([1, true, 'Sign in again to follow the logs.']);
	});

	it('read again after a moment lost, without stopping', async () => {
		const logs = follower();
		answers.queue.push(refuse(502, 'down'), answer(page([0], true)));
		await logs.start();
		expect(calls.fetchOwn).toEqual([TAIL, TAIL]);
		expect([logs.stopped, logs.complete, logs.error]).toEqual([false, true, '']);
	});

	it('tell the page of new lines after the tail and after each page that brings some, never after an empty one', async () => {
		const told: boolean[] = [];
		const logs = new LogsFollower(() => PATH, (tail) => told.push(tail), () => Promise.resolve());
		answers.queue.push(answer(page([0], false)), answer(page([], false)), answer(page([1], true)));
		await logs.start();
		expect(calls.fetchOwn).toEqual([TAIL, FOLLOW(0), FOLLOW(0)]);
		expect(told).toEqual([true, false]);
	});

	it('take nothing and read no more once let go during a read', async () => {
		const told: boolean[] = [];
		const logs = new LogsFollower(() => PATH, (tail) => told.push(tail), () => Promise.resolve());
		let release: (p: JobLogs) => void = () => {};
		answers.queue.push(() => new Promise((resolve) => (release = resolve)));
		const started = logs.start();
		logs.dispose();
		release(page([0], false));
		await started;
		expect([logs.lines.length, told.length, calls.fetchOwn.length]).toEqual([0, 0, 1]);
	});
});
