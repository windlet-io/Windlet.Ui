import { describe, expect, it } from 'vitest';
import type { JobLogLine, JobLogs } from './apiTypes';
import { caughtUp, earlierAfter, logFileText, mergeLines, parseLogsQuery, readAll, readEarlier, SHOWN_LINES, whenUnread } from './jobLogs';

const line = (seq: number, text = `line ${seq}\n`, stream: 'out' | 'err' = 'out'): JobLogLine => ({ seq, stream, at: '2026-10-25T09:00:00Z', text });

describe("a job's logs", () => {
	it('merge pages by seq, once each, in order', () => {
		expect(mergeLines([line(2), line(3)], [line(3), line(4), line(1)]).map((l) => l.seq)).toEqual([1, 2, 3, 4]);
	});

	it('keep the newest lines in view when a follow passes the bound', () => {
		const many = Array.from({ length: SHOWN_LINES + 10 }, (_, i) => line(i));
		const merged = mergeLines([], many);
		expect(merged).toHaveLength(SHOWN_LINES);
		expect(merged[0]?.seq).toBe(10);
		expect(merged.at(-1)?.seq).toBe(SHOWN_LINES + 9);
	});

	it('ask for the page before the first line shown, never before the start', () => {
		expect(earlierAfter(1200, 500)).toBe(699);
		expect(earlierAfter(300, 500)).toBe(-1);
		expect(earlierAfter(0, 500)).toBe(-1);
	});

	it('download as the text the job wrote, its pieces joined as they came', () => {
		expect(logFileText([line(0, 'a'), line(1, 'b\n', 'err'), line(2, 'c\n')])).toBe('ab\nc\n');
	});

	it('are read to their end only when the run is complete and a page came back short of its limit', () => {
		const page = (lines: number, complete: boolean) => ({ order: 'o', lines: Array.from({ length: lines }, (_, i) => line(i)), next: lines - 1, complete, dropped_bytes: 0, kept_until: null });
		expect(caughtUp(page(500, true), 500)).toBe(false);
		expect(caughtUp(page(499, true), 500)).toBe(true);
		expect(caughtUp(page(0, true), 500)).toBe(true);
		expect(caughtUp(page(3, false), 500)).toBe(false);
		expect(caughtUp(page(500, true), 500, true)).toBe(true);
	});

	it('try again only after what may pass, ask for the session again on a 401 and stop on a refusal', () => {
		expect(whenUnread(502)).toBe('again');
		expect(whenUnread(504)).toBe('again');
		expect(whenUnread(null)).toBe('again');
		expect(whenUnread(429)).toBe('again');
		expect(whenUnread(401)).toBe('session');
		expect(whenUnread(400)).toBe('stop');
		expect(whenUnread(404)).toBe('stop');
	});

	it('pass on only the parameters get-job-logs takes, within its bounds', () => {
		expect(parseLogsQuery(new URLSearchParams(''))).toEqual({ after: '-1', from: 'start', limit: '500', wait_seconds: '0' });
		expect(parseLogsQuery(new URLSearchParams('after=41&from=end&limit=2000&wait=25'))).toEqual({ after: '41', from: 'end', limit: '2000', wait_seconds: '25' });
		for (const bad of ['after=-2', 'after=1.5', 'after=x', 'from=middle', 'limit=0', 'limit=2001', 'wait=26', 'wait=-1'])
			expect(typeof parseLogsQuery(new URLSearchParams(bad))).toBe('string');
	});

	const readerOf = (seqs: number[], stuckAt?: number) => {
		const asked: number[] = [];
		const read = async (after: number, limit: number): Promise<JobLogs> => {
			asked.push(after);
			const lines = seqs.filter((s) => s > after).slice(0, limit).map((s) => line(s));
			const next = stuckAt ?? lines.at(-1)?.seq ?? after;
			return { order: 'o-1', lines, next, complete: true, dropped_bytes: 0, kept_until: null };
		};
		return { read, asked };
	};

	it('download every line of a log of whole pages, ending on the empty page after them', async () => {
		const { read, asked } = readerOf(Array.from({ length: 6 }, (_, i) => i));
		expect((await readAll(read, 3)).map((l) => l.seq)).toEqual([0, 1, 2, 3, 4, 5]);
		expect(asked).toEqual([-1, 2, 5]);
	});

	it('refuse a download whose next page would not move on, rather than give a part as the whole', async () => {
		const { read, asked } = readerOf([0, 1, 2, 3], -1);
		await expect(readAll(read, 2)).rejects.toThrow('did not move on past line -1');
		expect(asked).toEqual([-1]);
	});

	it('read the lines before the first shown, from the start when it is near it', async () => {
		const { read, asked } = readerOf([0, 1, 2, 3, 4]);
		expect((await readEarlier(read, 3, 500)).map((l) => l.seq)).toEqual([0, 1, 2]);
		expect(asked).toEqual([-1]);
	});

	it('step back past a gap until earlier lines are found', async () => {
		const { read, asked } = readerOf([0, 1, 2000, 2001]);
		expect((await readEarlier(read, 2000, 500)).map((l) => l.seq)).toEqual([0, 1]);
		expect(asked).toEqual([1499, 999, 499, -1]);
	});
});
