import type { Receipt, SpendingCap, UsageJob, UsageTotal } from './apiTypes';

const ms = (iso: string): number => Date.parse(iso);

const round = (x: number, places: number): number => {
	const p = 10 ** places;
	return Math.round(x * p) / p;
};

export const SECONDS_PER_HOUR = 3600;

export function endNote(job: Pick<UsageJob, 'cause' | 'end_inferred'>): { label: string; title: string } | null {
	if (job.cause === 'node') return { label: 'not billed', title: 'Its node ended it after it started: the node was at fault, not the order, so nothing was billed' };
	if (job.end_inferred) return { label: 'inferred', title: 'The workload was lost: billed to the last moment it was heard' };
	return null;
}

export function perHour(pricePerSecond: number): number {
	return pricePerSecond * SECONDS_PER_HOUR;
}

export function sumByCurrency(items: Pick<UsageJob, 'currency' | 'seconds' | 'cost'>[]): UsageTotal[] {
	const totals = new Map<string, { seconds: number; cost: number }>();
	for (const i of items) {
		const t = totals.get(i.currency) ?? { seconds: 0, cost: 0 };
		t.seconds += i.seconds;
		t.cost += i.cost;
		totals.set(i.currency, t);
	}
	return [...totals.entries()]
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([currency, t]) => ({ currency, seconds: round(t.seconds, 3), cost: round(t.cost, 6) }));
}

export function liveSeconds(startedAt: string | null, endedAt: string | null, now: number): number {
	if (!startedAt) return 0;
	const end = endedAt ? ms(endedAt) : now;
	return Math.max(0, (end - ms(startedAt)) / 1000);
}

export function costSoFar(receipt: Receipt | null, startedAt: string | null, endedAt: string | null, now: number): number {
	if (!receipt) return 0;
	return round(liveSeconds(startedAt, endedAt, now) * receipt.price_per_second, 6);
}

export function liveCap(cap: SpendingCap, read: UsageJob[], now: number): SpendingCap {
	let spent = 0;
	let released = 0;
	for (const j of read) {
		if (!j.running || j.currency !== cap.currency) continue;
		const cost = liveUsage(j, now).cost - j.cost;
		spent += cost;
		released += Math.min(cost, j.held ?? 0);
	}
	if (spent <= 0) return cap;
	return { ...cap, spent: round(cap.spent + spent, 6), held: round(Math.max(0, cap.held - released), 6) };
}

export function liveUsage<T extends UsageJob>(job: T, now: number): T {
	if (!job.running) return job;
	const last = job.intervals[job.intervals.length - 1];
	if (!last) return job;
	const extra = Math.max(0, (now - ms(last.to)) / 1000);
	if (extra === 0) return job;
	return {
		...job,
		seconds: round(job.seconds + extra, 3),
		cost: round(job.cost + extra * last.price_per_second * last.factor, 6)
	};
}
