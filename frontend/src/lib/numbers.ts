import type { PeerTransition, Receipt, UsageJob, UsageTotal } from './apiTypes';

const ms = (iso: string): number => Date.parse(iso);

const round = (x: number, places: number): number => {
	const p = 10 ** places;
	return Math.round(x * p) / p;
};

export const SECONDS_PER_HOUR = 3600;

export function perHour(pricePerSecond: number): number {
	return pricePerSecond * SECONDS_PER_HOUR;
}

export function onlineSeconds(transitions: PeerTransition[], from: string | null, to: string): number {
	const sorted = [...transitions].sort((a, b) => ms(a.at) - ms(b.at));
	const end = ms(to);
	const start = from === null ? -Infinity : ms(from);
	let total = 0;
	let upSince: number | null = null;
	for (const t of sorted) {
		const at = ms(t.at);
		if (t.type === 'PeerJoined') {
			if (upSince === null) upSince = at;
		} else if (upSince !== null) {
			total += Math.max(0, Math.min(at, end) - Math.max(upSince, start));
			upSince = null;
		}
	}
	if (upSince !== null) total += Math.max(0, end - Math.max(upSince, start));
	return round(total / 1000, 3);
}

export function rentedSeconds(jobs: Pick<UsageJob, 'seconds'>[]): number {
	return round(jobs.reduce((s, j) => s + j.seconds, 0), 3);
}

export function utilisation(rented: number, online: number): number {
	return online > 0 ? rented / online : 0;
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

export function netOf(gross: number, feeRate: number): number {
	return round(gross * (1 - feeRate), 6);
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

export interface DayPoint {
	day: string;
	date: Date;
	hours: number;
	cost: number;
}

const DAY_MS = 86_400_000;

export function dailySeries(jobs: UsageJob[], from: string, to: string, currency: string): DayPoint[] {
	const start = Math.floor(ms(from) / DAY_MS) * DAY_MS;
	const end = ms(to);
	const days: DayPoint[] = [];
	for (let d = start; d < end; d += DAY_MS) {
		days.push({ day: new Date(d).toISOString().slice(0, 10), date: new Date(d), hours: 0, cost: 0 });
	}
	for (const job of jobs) {
		if (job.currency !== currency) continue;
		for (const iv of job.intervals) {
			const a = Math.max(ms(iv.from), start);
			const b = Math.min(ms(iv.to), end);
			if (b <= a) continue;
			const rate = iv.price_per_second * iv.factor;
			for (let d = Math.floor(a / DAY_MS) * DAY_MS; d < b; d += DAY_MS) {
				const point = days[Math.round((d - start) / DAY_MS)];
				if (!point) continue;
				const secs = (Math.min(b, d + DAY_MS) - Math.max(a, d)) / 1000;
				point.hours += secs / SECONDS_PER_HOUR;
				point.cost += secs * rate;
			}
		}
	}
	return days.map((p) => ({ ...p, hours: round(p.hours, 3), cost: round(p.cost, 6) }));
}

export function upsertUsageJob<T extends UsageJob>(jobs: T[], job: T): T[] {
	const i = jobs.findIndex((j) => j.job === job.job && j.cloud === job.cloud);
	if (i === -1) return [...jobs, job];
	const next = jobs.slice();
	next[i] = job;
	return next;
}
