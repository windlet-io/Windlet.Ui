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
const CATCH = (after: number) => `${PATH}?after=${after}&limit=500`;
const WAIT = (after: number) => `${CATCH(after)}&wait=10`;

const line = (seq: number) => ({ seq, stream: 'out' as const, at: '2026-10-25T09:00:00Z', text: `line ${seq}\n` });
const heard = (seqs: number[], last = false, dropped = 0, missedThrough = -1) => ({ heard_at: 0, lines: seqs.map(line), dropped, last, missedThrough });

const page = (seqs: number[], complete: boolean): JobLogs => ({
	order: 'o-1',
	lines: seqs.map(line),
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
	it('say the lines were let go when the platform says so, apart from a job that wrote none (Windlet.Ui#273)', async () => {
		const gone = follower();
		answers.queue.push(answer({ ...page([], true), let_go: true }));
		await gone.start();
		expect([gone.complete, gone.letGo]).toEqual([true, true]);
		const silent = follower();
		answers.queue.push(answer(page([], true)));
		await silent.start();
		expect([silent.complete, silent.letGo]).toEqual([true, false]);
	});

	it('stop on a refused first read, saying why, and read the tail when tried again', async () => {
		const logs = follower();
		answers.queue.push(refuse(404, 'Not found.'));
		await logs.start();
		expect([logs.stopped, logs.loading, logs.error]).toEqual([true, false, 'Not found.']);

		answers.queue.push(answer(page([0, 1], false)));
		await logs.again();
		expect(calls.fetchOwn).toEqual([TAIL, TAIL]);
		expect([logs.stopped, logs.complete, logs.error]).toEqual([false, false, '']);
		expect(logs.lines.map((l) => l.seq)).toEqual([0, 1]);
	});

	it('read nothing more after the tail: new lines come on the stream, with no poll and no timer (Windlet.Ui#161)', async () => {
		const told: boolean[] = [];
		const logs = new LogsFollower(() => PATH, (tail) => told.push(tail), () => Promise.resolve());
		answers.queue.push(answer(page([0], false)));
		await logs.start();
		logs.hear(heard([0, 1, 2]));
		logs.hear(heard([0, 1, 2]));
		expect(calls.fetchOwn).toEqual([TAIL]);
		expect(logs.lines.map((l) => l.seq)).toEqual([0, 1, 2]);
		expect(logs.next).toBe(2);
		expect(told).toEqual([true, false]);
	});

	it('read the query once, after the last line held, where the lines heard skip some, and take what it brings', async () => {
		const logs = follower();
		answers.queue.push(answer(page([0], false)), answer(page([1, 2, 3], false)));
		await logs.start();
		logs.hear(heard([1, 3]));
		await vi.waitFor(() => expect(logs.lines.map((l) => l.seq)).toEqual([0, 1, 2, 3]));
		expect(calls.fetchOwn).toEqual([TAIL, WAIT(1)]);
	});

	it('hold the read for the lines skipped while the query does not have them yet, and stop holding once it answers none', async () => {
		const logs = follower();
		answers.queue.push(answer(page([0], false)), answer(page([1], false)), answer(page([2, 3], false)));
		await logs.start();
		logs.hear(heard([3]));
		await vi.waitFor(() => expect(logs.lines.map((l) => l.seq)).toEqual([0, 1, 2, 3]));
		expect(calls.fetchOwn).toEqual([TAIL, WAIT(0), WAIT(1)]);

		answers.queue.push(answer(page([], false)));
		logs.hear(heard([5]));
		await vi.waitFor(() => expect(calls.fetchOwn).toEqual([TAIL, WAIT(0), WAIT(1), WAIT(3)]));
		await new Promise((resolve) => setTimeout(resolve));
		answers.queue.push(answer(page([], false)));
		await logs.catchUp();
		expect(calls.fetchOwn.at(-1)).toBe(CATCH(3));
	});

	it('read what was missed once the tail is read, when the stream opened again during that read', async () => {
		const logs = follower();
		let release: (p: JobLogs) => void = () => {};
		answers.queue.push(() => new Promise((resolve) => (release = resolve)), answer(page([2], false)));
		const started = logs.start();
		await logs.catchUp();
		release(page([0, 1], false));
		await started;
		expect(calls.fetchOwn).toEqual([TAIL, CATCH(1)]);
		expect(logs.lines.map((l) => l.seq)).toEqual([0, 1, 2]);
	});

	it("reads after the last line held on a last telling with no lines, and is complete only as the query says", async () => {
		const logs = follower();
		answers.queue.push(answer(page([0, 1], false)), answer(page([], false)));
		await logs.start();
		logs.hear(heard([], true));
		await vi.waitFor(() => expect(calls.fetchOwn).toEqual([TAIL, CATCH(1)]));
		expect(logs.complete).toBe(false);
	});

	it('hold a read for the lines a telling says the stream missed, up to the highest seq missed', async () => {
		const logs = follower();
		answers.queue.push(answer(page([0], false)), answer(page([1, 2, 3, 4], true)));
		await logs.start();
		logs.hear(heard([], true, 0, 4));
		await vi.waitFor(() => expect(logs.lines.map((l) => l.seq)).toEqual([0, 1, 2, 3, 4]));
		expect(calls.fetchOwn).toEqual([TAIL, WAIT(0)]);
		expect(logs.complete).toBe(true);
	});

	it("is complete once a catch-up reaches the run's last line heard, though the query does not say so yet", async () => {
		const logs = follower();
		answers.queue.push(answer(page([0, 1, 2, 3], false)), answer(page([4, 5, 6], false)));
		await logs.start();
		logs.hear(heard([5, 6], true));
		await vi.waitFor(() => expect(logs.complete).toBe(true));
		expect(calls.fetchOwn).toEqual([TAIL, WAIT(3)]);
	});

	it('hear the same telling once, however often it is handed over', async () => {
		const logs = follower();
		answers.queue.push(answer(page([0], false)), answer(page([], false)));
		await logs.start();
		const same = heard([2]);
		logs.hear(same);
		logs.hear(same);
		logs.hear(same);
		await vi.waitFor(() => expect(calls.fetchOwn).toEqual([TAIL, WAIT(0)]));
		await new Promise((resolve) => setTimeout(resolve));
		expect(calls.fetchOwn).toEqual([TAIL, WAIT(0)]);
	});

	it("hold one read for the run's end lines when its end fact comes before they were told, and none once complete", async () => {
		const logs = follower();
		answers.queue.push(answer(page([0], false)), answer(page([1], true)));
		await logs.start();
		await logs.ended();
		expect(calls.fetchOwn).toEqual([TAIL, WAIT(0)]);
		expect(logs.complete).toBe(true);
		await logs.ended();
		expect(calls.fetchOwn).toEqual([TAIL, WAIT(0)]);
	});

	it('read what was missed while the stream was away, page after page until a short one', async () => {
		const logs = follower();
		const full = Array.from({ length: 500 }, (_, i) => i + 1);
		answers.queue.push(answer(page([0], false)), answer(page(full, false)), answer(page([501], false)));
		await logs.start();
		await logs.catchUp();
		expect(calls.fetchOwn).toEqual([TAIL, CATCH(0), CATCH(500)]);
		expect(logs.next).toBe(501);
	});

	it('read once more when asked again during a read, never two reads at once', async () => {
		const logs = follower();
		let release: (p: JobLogs) => void = () => {};
		answers.queue.push(answer(page([0], false)), () => new Promise((resolve) => (release = resolve)), answer(page([2], false)));
		await logs.start();
		const first = logs.catchUp();
		await logs.catchUp();
		release(page([1], false));
		await first;
		expect(calls.fetchOwn).toEqual([TAIL, CATCH(0), CATCH(1)]);
		expect(logs.lines.map((l) => l.seq)).toEqual([0, 1, 2]);
	});

	it("is complete once the run's last line heard is taken, and keeps what its node dropped", () => {
		const logs = follower();
		answers.queue.push(answer(page([0], false)));
		return logs.start().then(() => {
			logs.hear(heard([1], false, 64));
			expect([logs.complete, logs.dropped]).toEqual([false, 64]);
			logs.hear(heard([1, 2], true, 64));
			expect(logs.complete).toBe(true);
		});
	});

	it('hear nothing before the tail is read, nor once stopped', async () => {
		const logs = follower();
		logs.hear(heard([0, 1]));
		expect(logs.lines).toEqual([]);
		answers.queue.push(refuse(404, 'Not found.'));
		await logs.start();
		logs.hear(heard([0, 1]));
		expect(logs.lines).toEqual([]);
	});

	it('stop on a refused catch-up and, tried again, resume from the last line read without reading the tail again', async () => {
		const logs = follower();
		answers.queue.push(answer(page([0, 1], false)), refuse(400, 'after is the seq of the last line read.'));
		await logs.start();
		await logs.catchUp();
		expect(logs.stopped).toBe(true);

		answers.queue.push(answer(page([2], true)));
		await logs.again();
		expect(calls.fetchOwn).toEqual([TAIL, CATCH(1), CATCH(1)]);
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

describe("an order's logs read from the first line", () => {
	const FROM = (after: number) => `${PATH}?after=${after}&limit=2000`;
	const pageOf = (from: number, count: number, complete: boolean) => page(Array.from({ length: count }, (_, i) => from + i), complete);

	it('read every page from the first line rather than the tail, and hand each line on once, in order, then those heard', async () => {
		const taken: number[] = [];
		const logs = new LogsFollower(() => PATH, () => {}, () => Promise.resolve(), { fromStart: true, onTaken: (lines) => taken.push(...lines.map((l) => l.seq)) });
		answers.queue.push(answer(pageOf(0, 2000, false)), answer(pageOf(2000, 3, false)));
		await logs.start();
		expect(calls.fetchOwn).toEqual([FROM(-1), FROM(1999)]);
		expect(logs.loading).toBe(false);
		expect(taken).toEqual(Array.from({ length: 2003 }, (_, i) => i));

		logs.hear(heard([2001, 2002, 2003, 2004]));
		expect(taken.slice(-2)).toEqual([2003, 2004]);
	});

	it('is complete once a page short of its limit says so', async () => {
		const logs = new LogsFollower(() => PATH, () => {}, () => Promise.resolve(), { fromStart: true });
		answers.queue.push(answer(pageOf(0, 3, true)));
		await logs.start();
		expect(logs.complete).toBe(true);
	});
});
