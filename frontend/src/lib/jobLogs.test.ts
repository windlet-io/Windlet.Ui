import { describe, expect, it } from 'vitest';
import type { JobLogLine } from './apiTypes';
import { earlierAfter, logFileText, mergeLines, parseLogsQuery, SHOWN_LINES } from './jobLogs';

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

	it('pass on only the parameters get-job-logs takes, within its bounds', () => {
		expect(parseLogsQuery(new URLSearchParams(''))).toEqual({ after: '-1', from: 'start', limit: '500', wait_seconds: '0' });
		expect(parseLogsQuery(new URLSearchParams('after=41&from=end&limit=2000&wait=25'))).toEqual({ after: '41', from: 'end', limit: '2000', wait_seconds: '25' });
		for (const bad of ['after=-2', 'after=1.5', 'after=x', 'from=middle', 'limit=0', 'limit=2001', 'wait=26', 'wait=-1'])
			expect(typeof parseLogsQuery(new URLSearchParams(bad))).toBe('string');
	});
});
