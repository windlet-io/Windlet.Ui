import type { BestFact, Order, OrderAttempt, OrderBilled, Workload, WorkloadOutcome, WorkloadPhase } from './apiTypes';
import { allBooked, shortOfWord, whyNoRoom } from './menu';
import { formatBytes } from './format';
import { receiptOf, sizeOfReceipt } from './receipt';

const PHASE_OF: Record<string, WorkloadPhase> = {
	JobQueued: 'queued',
	JobPlaced: 'pulling',
	ImagePulling: 'pulling',
	ImagePulled: 'pulling',
	InputsFetched: 'pulling',
	JobStarted: 'running',
	OutputsStored: 'running',
	JobFinished: 'ended',
	JobFailed: 'ended',
	JobStopped: 'ended'
};

const OUTCOME_OF: Record<string, WorkloadOutcome> = {
	JobFinished: 'finished',
	JobFailed: 'failed',
	JobStopped: 'stopped'
};

const PHASE_RANK: Record<WorkloadPhase, number> = { queued: 0, pulling: 1, running: 2, ended: 3 };

export const PHASE_LABEL: Record<WorkloadPhase, string> = {
	queued: 'Queued',
	pulling: 'Pulling',
	running: 'Running',
	ended: 'Ended'
};

export function phaseOf(type: string): WorkloadPhase | null {
	return PHASE_OF[type] ?? null;
}

const UNTIL_IT_STARTS = 'Logs and readings begin once its job starts, and nothing is billed until then.';

export function beforeStart(order: Pick<Order, 'phase' | 'started_at' | 'ended_at'> & Partial<Pick<Order, 'attempt'>>): { notice: string | null; logs: string; readings: string } | null {
	if (order.started_at) return null;
	if (order.ended_at) {
		return { notice: null, logs: 'It ended before its job started, so it wrote nothing.', readings: 'It ended before its job started, so it has none.' };
	}
	return {
		notice:
			order.phase === 'queued'
				? (order.attempt ?? 1) > 1
					? `Its node failed it before it started, so it waits for a node that has not tried it. If none takes it in time it ends at no charge. To try again at once, stop it (Stop, or your agent's stop-job) and order it again. ${UNTIL_IT_STARTS}`
					: `Waiting for a node to take this order and get it ready. ${UNTIL_IT_STARTS}`
				: `Its node is getting the image and the inputs ready, which can take many minutes when they are large. ${UNTIL_IT_STARTS}`,
		logs: 'What the workload writes shows up here once it starts.',
		readings: 'Readings come here once it starts.'
	};
}

const WAITS_FOR: Record<string, string> = {
	not_offered: 'nothing on the market serves it',
	network: 'no node that serves it gives the network it asked for',
	port: 'no node that serves it gives a port',
	land: 'no node that serves it lands files in your storage',
	image: 'no node that serves it can pull its image'
};

export const UNPLACED_WHEN_WAIT_ENDS = 'If no card takes it before its wait is over, it ends unplaced at no charge.';

function ownDiskWords(diskBytes: number | null | undefined): string {
	const asks = typeof diskBytes === 'number' && diskBytes > 0 ? ` (${formatBytes(diskBytes)})` : '';
	return `the machine has less free disk than this order asks${asks}: free some on it, or stop this order and order it again asking less`;
}

export function waitsForNotice(order: Pick<Order, 'phase' | 'started_at' | 'ended_at'> & Partial<Pick<Order, 'waits_for' | 'asked' | 'receipt'>>): string | null {
	if (order.phase !== 'queued' || order.started_at || order.ended_at || !Array.isArray(order.waits_for)) return null;
	const reasons = order.waits_for;
	if (reasons.length === 0) return 'A card can take it now: it is placed within moments.';
	const asked = order.asked ?? (order.receipt && 'asked' in order.receipt ? order.receipt.asked : null);
	const ownDisk = asked === 'own' && reasons.includes('disk');
	const short = reasons.filter((r) => shortOfWord(r) !== null && !(ownDisk && r === 'disk'));
	const words = [
		...reasons.filter((r) => shortOfWord(r) === null).map((r) => WAITS_FOR[r] ?? r),
		...(short.length === 0 ? [] : allBooked(short) ? ['all booked'] : [`no room now: ${whyNoRoom(short)}`]),
		...(ownDisk ? [ownDiskWords(order.receipt?.disk_bytes)] : [])
	];
	return `Not placed yet: ${words.join('; ')}. ${UNPLACED_WHEN_WAIT_ENDS}`;
}

export type InputsFetching = { order: string; attempt: number; objects: number; objects_fetched: number; bytes: number; total_bytes: number | null; heard_at: number };

export const FETCHING_HEARD_WITHIN_MS = 120_000;

export function inputsFetchingOf(data: unknown, heardAt: number): InputsFetching | null {
	if (!data || typeof data !== 'object') return null;
	const d = data as Record<string, unknown>;
	const order = str(d.order);
	const attempt = int(d.attempt);
	const objects = int(d.objects);
	const fetched = int(d.objects_fetched);
	const bytes = int(d.bytes);
	const total = d.total_bytes === null ? null : int(d.total_bytes);
	if (order === null || attempt === null || objects === null || fetched === null || bytes === null || (total === null && d.total_bytes !== null)) return null;
	return { order, attempt, objects, objects_fetched: fetched, bytes, total_bytes: total, heard_at: heardAt };
}

export function fetchingNotice(
	order: Pick<Order, 'phase' | 'started_at' | 'ended_at' | 'attempt'>,
	fetching: InputsFetching | undefined,
	now: number,
	bytes: (n: number) => string,
	fetched = false
): string | null {
	if (!fetching || fetched || order.phase !== 'pulling' || order.started_at || order.ended_at) return null;
	if (fetching.attempt !== order.attempt || now - fetching.heard_at > FETCHING_HEARD_WITHIN_MS) return null;
	return `Its node is fetching its inputs: ${fetching.objects_fetched} of ${fetching.objects} ${fetching.objects === 1 ? 'object' : 'objects'} done, ${fetching.total_bytes === null ? `${bytes(fetching.bytes)} so far` : `${bytes(fetching.bytes)} of ${bytes(fetching.total_bytes)}`}. Nothing runs yet. ${UNTIL_IT_STARTS}`;
}

export type PullProgress = { order: string; attempt: number; unpacking: boolean; bytes: number; total_bytes: number; total_final: boolean; progress_pct: number | null; bytes_per_second: number | null; seconds_left: number | null; heard_at: number };

export function pullProgressOf(data: unknown, heardAt: number): PullProgress | null {
	if (!data || typeof data !== 'object') return null;
	const d = data as Record<string, unknown>;
	const order = str(d.order);
	const attempt = int(d.attempt);
	const bytes = int(d.bytes);
	const total = int(d.total_bytes);
	if (order === null || attempt === null || bytes === null || total === null) return null;
	return {
		order,
		attempt,
		unpacking: d.phase === 'unpacking',
		bytes,
		total_bytes: total,
		total_final: d.total_final === true,
		progress_pct: int(d.progress_pct),
		bytes_per_second: int(d.bytes_per_second),
		seconds_left: int(d.seconds_left),
		heard_at: heardAt
	};
}

export type JobStarting = { order: string; attempt: number; step: string; heard_at: number };

export function jobStartingOf(data: unknown, heardAt: number): JobStarting | null {
	if (!data || typeof data !== 'object') return null;
	const d = data as Record<string, unknown>;
	const order = str(d.order);
	const attempt = int(d.attempt);
	const step = str(d.step);
	if (order === null || attempt === null || step === null) return null;
	return { order, attempt, step, heard_at: heardAt };
}

const STARTING_STEP: Record<string, string> = {
	disk: 'making its disk',
	network: 'opening its closed network',
	container: 'setting up its container and card'
};

export function startingNotice(order: Pick<Order, 'phase' | 'started_at' | 'ended_at' | 'attempt'>, starting: JobStarting | undefined, now: number): string | null {
	if (!starting || order.phase !== 'pulling' || order.started_at || order.ended_at) return null;
	if (starting.attempt !== order.attempt || now - starting.heard_at > FETCHING_HEARD_WITHIN_MS) return null;
	return `Its node has its image and is ${STARTING_STEP[starting.step] ?? 'setting it up'}. ${UNTIL_IT_STARTS}`;
}

export function pullNotice(
	order: Pick<Order, 'phase' | 'started_at' | 'ended_at' | 'attempt'>,
	pull: PullProgress | undefined,
	now: number,
	bytes: (n: number) => string,
	duration: (s: number) => string,
	pulled = false
): string | null {
	if (!pull || pulled || order.phase !== 'pulling' || order.started_at || order.ended_at) return null;
	if (pull.attempt !== order.attempt || now - pull.heard_at > FETCHING_HEARD_WITHIN_MS) return null;
	const done = pull.progress_pct === null ? '' : `, ${pull.progress_pct}% done`;
	if (pull.unpacking) return `Its node has downloaded its image, ${bytes(pull.total_bytes)}, and is unpacking it${done}. ${UNTIL_IT_STARTS}`;
	const rate = pull.bytes_per_second ? `, ${bytes(pull.bytes_per_second)}/s` : '';
	const left = pull.seconds_left === null ? '' : `, about ${duration(pull.seconds_left)} left`;
	return `Its node is pulling its image: ${bytes(pull.bytes)} ${pull.total_final ? `of ${bytes(pull.total_bytes)}` : 'so far'}${rate}${left}. ${UNTIL_IT_STARTS}`;
}

export function readiedThisAttempt(facts: readonly BestFact[], order: string): { pulled: boolean; fetched: boolean } {
	const own = facts.filter((f) => f.correlationid === order);
	const since = own.slice(own.findLastIndex((f) => f.type === 'JobPlaced') + 1);
	return { pulled: since.some((f) => f.type === 'ImagePulled'), fetched: since.some((f) => f.type === 'InputsFetched') };
}

export function readyingNotice(
	order: Pick<Order, 'phase' | 'started_at' | 'ended_at' | 'attempt'>,
	fetching: InputsFetching | undefined,
	pull: PullProgress | undefined,
	now: number,
	bytes: (n: number) => string,
	duration: (s: number) => string,
	done: { pulled: boolean; fetched: boolean },
	starting?: JobStarting
): string | null {
	return (
		fetchingNotice(order, fetching, now, bytes, done.fetched) ??
		pullNotice(order, pull, now, bytes, duration, done.pulled || done.fetched) ??
		startingNotice(order, starting, now)
	);
}

export function exitNotice(order: Pick<Order, 'exit_code'>): string | null {
	return order.exit_code ? `Its job exited ${order.exit_code}, its own failure: its logs say why.` : null;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function blank(order: string, fact: BestFact): Workload {
	return {
		job: null,
		order,
		cloud: str(fact.data.cloud) ?? '',
		size: null,
		phase: 'queued',
		attempt: 1,
		queued_at: fact.time,
		started_at: null,
		ended_at: null,
		outcome: null,
		reason: null,
		deadline_seconds: null,
		receipt: null,
		node: null,
		device: null,
		holder: 'self'
	};
}

function advance(w: Workload, phase: WorkloadPhase): Workload {
	if (w.phase === 'ended') return w;
	return PHASE_RANK[phase] >= PHASE_RANK[w.phase] ? { ...w, phase } : w;
}

function sizeName(v: unknown): string | null {
	if (typeof v === 'string') return str(v);
	if (v && typeof v === 'object') return str((v as Record<string, unknown>).name);
	return null;
}

export function foldWorkloads(facts: BestFact[], initial: Workload[] = []): Workload[] {
	const rows = new Map<string, Workload>(initial.map((w) => [w.order, w]));
	const byCorrelation = new Map<string, string>();
	const byJob = new Map<string, string>();
	const earlier = new Set<string>();
	const attemptStarts = new Map<string, number>();
	for (const w of initial) if (w.job) byJob.set(w.job, w.order);
	facts.forEach((fact, i) => {
		if (fact.type !== 'JobQueued') return;
		const order = str(fact.data.order);
		const row = order ? rows.get(order) : undefined;
		if (order && row && !attemptStarts.has(order) && (int(fact.data.attempt) ?? 1) >= row.attempt) attemptStarts.set(order, i);
	});

	const find = (fact: BestFact): string | null => {
		const d = fact.data;
		const order = str(d.order);
		if (order && rows.has(order)) return order;
		const job = str(d.job);
		if (job && rows.has(job)) return job;
		if (job && byJob.has(job)) return byJob.get(job) ?? null;
		if (fact.correlationid && byCorrelation.has(fact.correlationid)) return byCorrelation.get(fact.correlationid) ?? null;
		return null;
	};

	for (const [i, fact] of facts.entries()) {
		const d = fact.data;
		if (fact.type === 'JobQueued') {
			const order = str(d.order);
			if (!order) continue;
			const prior = rows.get(order);
			const attempt = int(d.attempt) ?? 1;
			if (prior && attempt < prior.attempt) {
				earlier.add(order);
				continue;
			}
			earlier.delete(order);
			const base =
				prior && attempt > prior.attempt
					? { ...prior, phase: 'queued' as const, job: null, started_at: null, ended_at: null, outcome: null, reason: null, node: null, device: null, receipt: null }
					: prior;
			const row: Workload = {
				...(base ?? blank(order, fact)),
				cloud: str(d.cloud) ?? base?.cloud ?? '',
				size: sizeName(d.size) ?? base?.size ?? null,
				...(str(d.asked) ? { asked: str(d.asked) } : {}),
				holder: str(d.holder) ?? base?.holder ?? 'self',
				deadline_seconds: int(d.deadline_seconds) ?? base?.deadline_seconds ?? null,
				receipt: receiptOf(d.receipt) ?? base?.receipt ?? null,
				attempt,
				queued_at: fact.time
			};
			rows.set(order, row);
			if (fact.correlationid) byCorrelation.set(fact.correlationid, order);
			continue;
		}
		if (fact.type === 'RunMetered') {
			const key = find(fact);
			const prior = key ? rows.get(key) : undefined;
			const billed = billedOf(d);
			if (key && prior && billed) rows.set(key, { ...prior, billed, reason: billed.cause === 'node' ? notBilled(prior.reason) : prior.reason });
			continue;
		}
		const phase = phaseOf(fact.type);
		if (!phase) continue;
		const key = find(fact);
		if (!key || earlier.has(key) || (attemptStarts.get(key) ?? -1) > i) continue;
		const prior = rows.get(key);
		if (!prior) continue;
		const job = str(d.job);
		if (job && prior.job && job !== prior.job) continue;
		let w = advance(prior, phase);
		if (fact.type === 'JobPlaced') {
			w = { ...w, node: str(d.peer) ?? w.node, device: str(d.device) ?? w.device, receipt: receiptOf(d.receipt) ?? w.receipt };
		}
		if (fact.type === 'JobStarted') {
			w = {
				...w,
				job: job ?? w.job,
				node: str(d.peer) ?? w.node,
				device: str(d.device) ?? w.device,
				holder: str(d.holder) ?? w.holder,
				receipt: receiptOf(d.receipt) ?? w.receipt,
				size: sizeOfReceipt(receiptOf(d.receipt)) ?? w.size,
				started_at: w.started_at ?? fact.time
			};
			if (job) byJob.set(job, key);
		}
		if (phase === 'ended' && prior.phase !== 'ended') {
			w = { ...w, ended_at: fact.time, outcome: OUTCOME_OF[fact.type] ?? null, reason: str(d.reason) };
		}
		rows.set(key, w);
	}
	return [...rows.values()].sort((a, b) => b.queued_at.localeCompare(a.queued_at));
}

export const NOT_BILLED = 'the node was at fault, not the order, so nothing was billed';

function notBilled(reason: string | null): string {
	if (reason?.includes(NOT_BILLED)) return reason;
	return reason ? `${reason}; ${NOT_BILLED}` : NOT_BILLED;
}

function billedOf(d: Record<string, unknown>): OrderBilled | null {
	const seconds = typeof d.billed_seconds === 'number' ? d.billed_seconds : null;
	const cost = typeof d.cost === 'number' ? d.cost : null;
	const cause = d.cause === 'job' || d.cause === 'client' || d.cause === 'node' ? d.cause : null;
	return seconds === null || cost === null || cause === null ? null : { seconds, cost, cause };
}

export function earlierAttempts(order: Pick<Order, 'attempts'>): OrderAttempt[] {
	return (order.attempts ?? []).filter((a) => int(a.attempt) !== null && str(a.reason) !== null).sort((a, b) => a.attempt - b.attempt);
}

export function isLive(w: { phase: WorkloadPhase }): boolean {
	return w.phase !== 'ended';
}

export function endedNewestFirst<T extends { phase: WorkloadPhase; ended_at: string | null }>(rows: T[]): T[] {
	return rows.filter((r) => !isLive(r)).sort((a, b) => (b.ended_at ?? '').localeCompare(a.ended_at ?? ''));
}

export function upsertBy<T>(rows: T[], row: T, key: (r: T) => string): T[] {
	const k = key(row);
	const i = rows.findIndex((r) => key(r) === k);
	if (i === -1) return [row, ...rows];
	const next = rows.slice();
	next[i] = row;
	return next;
}
