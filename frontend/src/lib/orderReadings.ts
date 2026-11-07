import type { JobStats, JobStatsPoint, Spread } from './apiTypes';

export interface OrderReading extends JobStatsPoint {
	order: string;
	memory_total_bytes: number | null;
}

export interface HeardReadings {
	heard_at: number;
	points: OrderReading[];
}

export const READINGS_HEARD_KEPT = 1000;
export const ORDER_HEARD_WITHIN_MS = 10 * 60_000;
export const REBASE_AFTER = 120;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function orderReadingOf(data: unknown): OrderReading | null {
	if (!data || typeof data !== 'object') return null;
	const d = data as Record<string, unknown>;
	if (typeof d.order !== 'string' || d.order === '' || typeof d.at !== 'string' || Number.isNaN(Date.parse(d.at))) return null;
	return {
		order: d.order,
		at: d.at,
		utilisation_pct: num(d.utilisation_pct),
		memory_used_bytes: num(d.memory_used_bytes),
		memory_total_bytes: num(d.memory_total_bytes),
		power_w: num(d.power_w),
		temperature_c: num(d.temperature_c)
	};
}

export function keepReading(kept: Record<string, HeardReadings>, reading: OrderReading, now: number): Record<string, HeardReadings> {
	const recent = Object.entries(kept).filter(([order, heard]) => order === reading.order || now - heard.heard_at <= ORDER_HEARD_WITHIN_MS);
	const before = kept[reading.order]?.points ?? [];
	const last = before.at(-1);
	if (last && Date.parse(reading.at) <= Date.parse(last.at)) return kept;
	const points = [...before, reading].slice(-READINGS_HEARD_KEPT);
	return { ...Object.fromEntries(recent), [reading.order]: { heard_at: now, points } };
}

export function heardSince(stats: JobStats, heard: OrderReading[] | undefined): OrderReading[] {
	const order = stats.order;
	if (!heard || heard.length === 0 || order.ended_at !== null || !order.started_at) return [];
	const readAt = Date.parse(order.started_at) + stats.run_seconds * 1000;
	return heard.filter((p) => Date.parse(p.at) > readAt);
}

export interface Rebased {
	last: string | null;
	heard: number;
}

export function rebaseDue(heard: number, last: string | null, rebased: Rebased | undefined): boolean {
	if (heard < REBASE_AFTER) return false;
	return !rebased || last !== rebased.last || heard >= rebased.heard + REBASE_AFTER;
}

type SpreadKey = 'utilisation_pct' | 'memory_used_bytes' | 'power_w';

export function liveStats(stats: JobStats, fresh: OrderReading[]): JobStats {
	if (fresh.length === 0) return stats;
	const kept = stats.readings_kept;
	const values = (key: keyof Omit<JobStatsPoint, 'at'>) => fresh.map((p) => p[key]).filter((v): v is number => v !== null);
	const spread = (s: Spread, key: SpreadKey): Spread => {
		const vs = values(key);
		if (vs.length === 0) return s;
		const sum = vs.reduce((a, b) => a + b, 0);
		return {
			avg: s.avg === null || kept === 0 ? sum / vs.length : (s.avg * kept + sum) / (kept + vs.length),
			max: Math.max(s.max ?? -Infinity, ...vs)
		};
	};
	const temperatures = values('temperature_c');
	const total =
		fresh
			.map((p) => p.memory_total_bytes)
			.filter((v): v is number => v !== null)
			.at(-1) ?? null;
	return {
		...stats,
		readings_kept: kept + fresh.length,
		summary: {
			...stats.summary,
			utilisation_pct: spread(stats.summary.utilisation_pct, 'utilisation_pct'),
			memory_used_bytes: spread(stats.summary.memory_used_bytes, 'memory_used_bytes'),
			memory_total_bytes: stats.summary.memory_total_bytes ?? total,
			power_w: spread(stats.summary.power_w, 'power_w'),
			temperature_c: {
				max: temperatures.length === 0 ? stats.summary.temperature_c.max : Math.max(stats.summary.temperature_c.max ?? -Infinity, ...temperatures)
			}
		},
		series: [
			...stats.series,
			...fresh.map((p) => ({
				at: p.at,
				utilisation_pct: p.utilisation_pct,
				memory_used_bytes: p.memory_used_bytes,
				power_w: p.power_w,
				temperature_c: p.temperature_c
			}))
		]
	};
}
