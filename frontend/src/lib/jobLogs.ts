import type { JobLogLine, JobLogs } from './apiTypes';

export const LOGS_PAGE = 500;
export const DOWNLOAD_PAGE = 2000;
export const SHOWN_LINES = 5000;
export const LOGS_HEARD_KEPT = 2000;
export const GAP_WAIT_SECONDS = 10;
export const LOGS_HEARD_WITHIN_MS = 10 * 60_000;

export interface LogsQuery {
	after: string;
	from: 'start' | 'end';
	limit: string;
	wait_seconds: string;
}

function bounded(search: URLSearchParams, name: string, fallback: number, min: number, max: number): string | null {
	const raw = search.get(name);
	if (raw === null || raw === '') return String(fallback);
	if (!/^-?\d+$/.test(raw)) return null;
	const n = Number(raw);
	return n < min || n > max ? null : String(n);
}

export function parseLogsQuery(search: URLSearchParams): LogsQuery | string {
	const after = bounded(search, 'after', -1, -1, Number.MAX_SAFE_INTEGER);
	if (after === null) return 'after is the seq of the last line read, -1 or more.';
	const from = search.get('from') || 'start';
	if (from !== 'start' && from !== 'end') return 'from is start or end.';
	const limit = bounded(search, 'limit', LOGS_PAGE, 1, DOWNLOAD_PAGE);
	if (limit === null) return `limit is 1 to ${DOWNLOAD_PAGE}.`;
	const wait = bounded(search, 'wait', 0, 0, 25);
	if (wait === null) return 'wait is 0 to 25 seconds.';
	return { after, from, limit, wait_seconds: wait };
}

export function mergeLines(shown: JobLogLine[], incoming: JobLogLine[], cap = SHOWN_LINES): JobLogLine[] {
	const bySeq = new Map<number, JobLogLine>();
	for (const line of shown) bySeq.set(line.seq, line);
	for (const line of incoming) if (!bySeq.has(line.seq)) bySeq.set(line.seq, line);
	const merged = [...bySeq.values()].sort((a, b) => a.seq - b.seq);
	return merged.length > cap ? merged.slice(merged.length - cap) : merged;
}

export interface ToldLogs {
	order: string;
	lines: JobLogLine[];
	dropped: number;
	last: boolean;
	missedThrough: number;
}

export interface HeardLogs {
	heard_at: number;
	lines: JobLogLine[];
	dropped: number;
	last: boolean;
	missedThrough: number;
}

function logLineOf(v: unknown): JobLogLine | null {
	if (!v || typeof v !== 'object') return null;
	const l = v as Record<string, unknown>;
	if (typeof l.seq !== 'number' || !Number.isSafeInteger(l.seq) || l.seq < 0) return null;
	if ((l.stream !== 'out' && l.stream !== 'err') || typeof l.at !== 'string' || typeof l.text !== 'string') return null;
	return { seq: l.seq, stream: l.stream, at: l.at, text: l.text };
}

export function orderLogsOf(data: unknown): ToldLogs | null {
	if (!data || typeof data !== 'object') return null;
	const d = data as Record<string, unknown>;
	if (typeof d.order !== 'string' || d.order === '' || !Array.isArray(d.lines)) return null;
	const lines = d.lines.map(logLineOf);
	if (lines.some((l) => l === null)) return null;
	const missed = typeof d.missed_through === 'number' && Number.isSafeInteger(d.missed_through) && d.missed_through >= 0 ? d.missed_through : -1;
	return { order: d.order, lines: lines as JobLogLine[], dropped: typeof d.dropped_bytes === 'number' && d.dropped_bytes > 0 ? d.dropped_bytes : 0, last: d.last === true, missedThrough: missed };
}

export function keepLogs(kept: Record<string, HeardLogs>, told: ToldLogs, now: number): Record<string, HeardLogs> {
	const recent = Object.entries(kept).filter(([order, heard]) => order === told.order || now - heard.heard_at <= LOGS_HEARD_WITHIN_MS);
	const was = kept[told.order];
	return {
		...Object.fromEntries(recent),
		[told.order]: {
			heard_at: now,
			lines: mergeLines(was?.lines ?? [], told.lines, LOGS_HEARD_KEPT),
			dropped: Math.max(was?.dropped ?? 0, told.dropped),
			last: (was?.last ?? false) || told.last,
			missedThrough: Math.max(was?.missedThrough ?? -1, told.missedThrough)
		}
	};
}

export function followOn(next: number, heard: JobLogLine[]): { taken: JobLogLine[]; gap: boolean } {
	const fresh = heard.filter((l) => l.seq > next);
	const taken: JobLogLine[] = [];
	for (const line of fresh) {
		if (line.seq !== next + 1 + taken.length) break;
		taken.push(line);
	}
	return { taken, gap: taken.length < fresh.length };
}

export function caughtUp(page: JobLogs, limit: number, tail = false): boolean {
	return page.complete && (tail || page.lines.length < limit);
}

export function whenUnread(status: number | null): 'again' | 'session' | 'stop' {
	if (status === null || status >= 500 || status === 429 || status === 408) return 'again';
	if (status === 401) return 'session';
	return 'stop';
}

export function earlierAfter(first: number, limit: number): number {
	return Math.max(-1, first - 1 - limit);
}

export type PageReader = (after: number, limit: number) => Promise<JobLogs>;

export async function readEarlier(read: PageReader, first: number, limit = LOGS_PAGE, tries = 20): Promise<JobLogLine[]> {
	let after = earlierAfter(first, limit);
	for (let i = 0; i < tries; i++) {
		const found = (await read(after, limit)).lines.filter((l) => l.seq < first);
		if (found.length > 0 || after === -1) return found;
		after = earlierAfter(after + 1, limit);
	}
	return [];
}

export async function readAll(read: PageReader, limit = DOWNLOAD_PAGE): Promise<JobLogLine[]> {
	const all: JobLogLine[] = [];
	let after = -1;
	while (true) {
		const page = await read(after, limit);
		all.push(...page.lines);
		if (page.lines.length < limit) return all;
		if (page.next <= after) throw new Error(`The logs did not move on past line ${after}, so the download would be cut short.`);
		after = page.next;
	}
}

export function logFileText(lines: JobLogLine[]): string {
	return lines.map((l) => l.text).join('');
}
