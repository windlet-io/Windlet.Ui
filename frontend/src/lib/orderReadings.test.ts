import { describe, expect, it } from 'vitest';
import type { JobStats } from './apiTypes';
import { heardSince, keepReading, liveStats, ORDER_HEARD_WITHIN_MS, orderReadingOf, READINGS_HEARD_KEPT, REBASE_AFTER, rebaseDue, type OrderReading } from './orderReadings';
import { GET_JOB_STATS } from './server/testAnswers';

const running: JobStats = {
	...GET_JOB_STATS,
	run_seconds: 7,
	order: {
		...GET_JOB_STATS.order,
		started_at: '2026-10-25T14:02:10Z',
		ended_at: null
	}
};

const point = (at: string, over: Partial<OrderReading> = {}): OrderReading => ({
	order: running.order.order,
	at,
	utilisation_pct: 50,
	memory_used_bytes: 4294967296,
	memory_total_bytes: 25769803776,
	power_w: 100,
	temperature_c: 70,
	...over
});

describe('order readings', () => {
	it('reads a told point, its numbers or null, and nothing without its order or a time', () => {
		expect(
			orderReadingOf({
				order: 'o-1',
				at: '2026-10-25T14:02:20Z',
				utilisation_pct: 92,
				memory_used_bytes: 6,
				memory_total_bytes: 10,
				power_w: null,
				temperature_c: 'hot'
			})
		).toEqual({
			order: 'o-1',
			at: '2026-10-25T14:02:20Z',
			utilisation_pct: 92,
			memory_used_bytes: 6,
			memory_total_bytes: 10,
			power_w: null,
			temperature_c: null
		});
		expect(orderReadingOf({ at: '2026-10-25T14:02:20Z' })).toBeNull();
		expect(orderReadingOf({ order: 'o-1', at: 'soon' })).toBeNull();
		expect(orderReadingOf(null)).toBeNull();
	});

	it('keeps the points heard of each order, the latest ones only, forgetting an order not heard of for ten minutes by the browser, whatever its points say', () => {
		const now = Date.parse('2026-10-25T15:00:00Z');
		const ahead = new Date(now + 3_600_000).toISOString();
		let kept = keepReading({}, { ...point(ahead), order: 'o-old' }, now - ORDER_HEARD_WITHIN_MS - 1);
		kept = keepReading(kept, { ...point(new Date(now - 3_600_000).toISOString()), order: 'o-skewed' }, now - 1000);
		for (let i = 0; i < READINGS_HEARD_KEPT + 5; i++) kept = keepReading(kept, point(new Date(now - 1000 + i).toISOString()), now);
		expect(Object.keys(kept).sort()).toEqual(['o-skewed', running.order.order].sort());
		expect(kept[running.order.order]?.heard_at).toBe(now);
		expect(kept[running.order.order]?.points).toHaveLength(READINGS_HEARD_KEPT);
		expect(kept[running.order.order]?.points.at(-1)?.at).toBe(new Date(now - 1000 + READINGS_HEARD_KEPT + 4).toISOString());
	});

	it('takes only the points heard after the API read the series, its start plus the seconds it had run, whatever bucket they fall in, of a running order', () => {
		const heard = [point('2026-10-25T14:02:15Z'), point('2026-10-25T14:02:17Z'), point('2026-10-25T14:02:18Z'), point('2026-10-25T14:02:25Z')];
		expect(heardSince(running, heard).map((p) => p.at)).toEqual(['2026-10-25T14:02:18Z', '2026-10-25T14:02:25Z']);
		expect(heardSince({ ...running, interval_seconds: 30 }, heard).map((p) => p.at)).toEqual(['2026-10-25T14:02:18Z', '2026-10-25T14:02:25Z']);
		expect(heardSince({ ...running, run_seconds: 0, series: [] }, heard)).toHaveLength(4);
		expect(heardSince({ ...running, order: { ...running.order, ended_at: '2026-10-25T14:03:00Z' } }, heard)).toEqual([]);
		expect(heardSince(running, undefined)).toEqual([]);
	});

	it('reads the series again once enough points are heard after the latest one heard when it last asked, whatever the read did to what is folded', () => {
		const heard = (n: number, from = 0) => Array.from({ length: n }, (_, i) => point(new Date(Date.parse('2026-10-25T14:02:20Z') + (from + i) * 5000).toISOString()));
		expect(rebaseDue(heard(REBASE_AFTER - 1), undefined)).toBe(false);
		expect(rebaseDue(heard(REBASE_AFTER), undefined)).toBe(true);
		const asked = heard(REBASE_AFTER).at(-1)?.at;
		expect(rebaseDue(heard(REBASE_AFTER + 5), asked)).toBe(false);
		expect(rebaseDue(heard(REBASE_AFTER, REBASE_AFTER), asked)).toBe(true);
		expect(rebaseDue(heard(REBASE_AFTER - 1, REBASE_AFTER), asked)).toBe(false);
		expect(rebaseDue(heard(READINGS_HEARD_KEPT, 900), heard(1, 900 + READINGS_HEARD_KEPT - REBASE_AFTER - 1)[0]?.at)).toBe(true);
	});

	it('keeps a reading heard twice, or out of order, once', () => {
		const now = Date.parse('2026-10-25T15:00:00Z');
		let kept = keepReading({}, point('2026-10-25T14:02:20Z'), now);
		kept = keepReading(kept, point('2026-10-25T14:02:20Z'), now);
		kept = keepReading(kept, point('2026-10-25T14:02:19Z'), now);
		kept = keepReading(kept, point('2026-10-25T14:02:25Z'), now);
		expect(kept[running.order.order]?.points.map((p) => p.at)).toEqual(['2026-10-25T14:02:20Z', '2026-10-25T14:02:25Z']);
	});

	it('adds the points heard to the series and folds them into the summary, a null value leaving its figure as read', () => {
		const shown = liveStats(running, [
			point('2026-10-25T14:02:20Z', { utilisation_pct: 100, power_w: null }),
			point('2026-10-25T14:02:25Z', {
				utilisation_pct: 60,
				temperature_c: 80,
				power_w: null
			})
		]);
		expect(shown.series.map((p) => p.at)).toEqual(['2026-10-25T14:02:15Z', '2026-10-25T14:02:20Z', '2026-10-25T14:02:25Z']);
		expect(shown.series[1]).toEqual({
			at: '2026-10-25T14:02:20Z',
			utilisation_pct: 100,
			memory_used_bytes: 4294967296,
			power_w: null,
			temperature_c: 70
		});
		expect(shown.readings_kept).toBe(3);
		expect(shown.summary.utilisation_pct).toEqual({
			avg: (92 + 100 + 60) / 3,
			max: 100
		});
		expect(shown.summary.memory_used_bytes.max).toBe(8589934592);
		expect(shown.summary.power_w).toEqual(running.summary.power_w);
		expect(shown.summary.temperature_c.max).toBe(80);
		expect(liveStats(running, [])).toBe(running);
	});

	it('takes the averages from the points heard alone when none was read, and the memory total from the latest point', () => {
		const empty: JobStats = {
			...running,
			readings_kept: 0,
			series: [],
			summary: {
				utilisation_pct: { avg: null, max: null },
				memory_used_bytes: { avg: null, max: null },
				memory_total_bytes: null,
				power_w: { avg: null, max: null },
				temperature_c: { max: null },
				energy_j: null
			}
		};
		const shown = liveStats(empty, [
			point('2026-10-25T14:02:20Z', { utilisation_pct: 40 }),
			point('2026-10-25T14:02:25Z', {
				utilisation_pct: 60,
				memory_total_bytes: 1
			})
		]);
		expect(shown.summary.utilisation_pct).toEqual({ avg: 50, max: 60 });
		expect(shown.summary.memory_total_bytes).toBe(1);
		expect(shown.summary.temperature_c.max).toBe(70);
	});
});
