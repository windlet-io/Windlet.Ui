import { describe, expect, it } from 'vitest';
import type { UsageJob } from './apiTypes';
import { costSoFar, dailySeries, liveUsage, netOf, onlineSeconds, perHour, rentedSeconds, sumByCurrency, upsertUsageJob, utilisation } from './numbers';

const at = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 20, h, m)).toISOString();

function job(partial: Partial<UsageJob> & Pick<UsageJob, 'job' | 'seconds' | 'cost' | 'currency'>): UsageJob {
	return {
		order: null,
		cloud: 'windlet',
		peer: 'host-a1',
		size: 'large',
		started: at(0),
		ended: at(1),
		running: false,
		end_inferred: false,
		factor: 1,
		intervals: [],
		...partial
	};
}

describe('onlineSeconds', () => {
	const transitions = [
		{ type: 'PeerJoined' as const, at: at(8) },
		{ type: 'PeerLost' as const, at: at(12) },
		{ type: 'PeerJoined' as const, at: at(14) }
	];

	it('sums the time Up between joins and losses, counting an open stretch to the end', () => {
		expect(onlineSeconds(transitions, null, at(16))).toBe(6 * 3600);
	});

	it('clips to the window', () => {
		expect(onlineSeconds(transitions, at(10), at(15))).toBe(3 * 3600);
	});

	it('reads facts in time order whatever order they come in', () => {
		expect(onlineSeconds([...transitions].reverse(), null, at(16))).toBe(6 * 3600);
	});

	it('counts nothing for a loss with no join before it, or a repeated join', () => {
		expect(onlineSeconds([{ type: 'PeerLost', at: at(9) }], null, at(16))).toBe(0);
		expect(onlineSeconds([{ type: 'PeerJoined', at: at(9) }, { type: 'PeerJoined', at: at(10) }], null, at(11))).toBe(2 * 3600);
	});
});

describe('rented, utilisation and earnings', () => {
	const jobs = [
		job({ job: 'a', seconds: 3600, cost: 0.684, currency: 'GBP' }),
		job({ job: 'b', seconds: 1800, cost: 0.198, currency: 'GBP' }),
		job({ job: 'c', seconds: 600, cost: 0.5, currency: 'EUR' })
	];

	it('sums billed seconds', () => {
		expect(rentedSeconds(jobs)).toBe(6000);
	});

	it('is rented over online, and zero with no online time', () => {
		expect(utilisation(1800, 3600)).toBe(0.5);
		expect(utilisation(10, 0)).toBe(0);
	});

	it('totals per currency, never across currencies, in code order', () => {
		expect(sumByCurrency(jobs)).toEqual([
			{ currency: 'EUR', seconds: 600, cost: 0.5 },
			{ currency: 'GBP', seconds: 5400, cost: 0.882 }
		]);
	});

	it('takes the fee off the gross for the net', () => {
		expect(netOf(100, 0.1)).toBe(90);
		expect(netOf(0.882, 0.15)).toBeCloseTo(0.7497, 6);
	});
});

describe('prices', () => {
	it('turns a price per second into a price per hour', () => {
		expect(perHour(0.00019)).toBeCloseTo(0.684, 10);
		expect(perHour(0)).toBe(0);
	});

	it('costs a running job up to now at its receipt price', () => {
		const receipt = { size: 'large', price_per_second: 0.0002, currency: 'GBP' };
		const now = Date.parse(at(1));
		expect(costSoFar(receipt, at(0), null, now)).toBeCloseTo(0.72, 6);
		expect(costSoFar(receipt, at(0), at(0, 30), now)).toBeCloseTo(0.36, 6);
		expect(costSoFar(null, at(0), null, now)).toBe(0);
	});

	it('extends a running usage row from its last interval to now', () => {
		const running = job({
			job: 'r',
			seconds: 60,
			cost: 0.012,
			currency: 'GBP',
			running: true,
			ended: null,
			intervals: [{ from: at(0), to: at(0, 1), seconds: 60, price_per_second: 0.0002, factor: 1, cost: 0.012 }]
		});
		const later = liveUsage(running, Date.parse(at(0, 2)));
		expect(later.seconds).toBe(120);
		expect(later.cost).toBeCloseTo(0.024, 6);
		expect(liveUsage({ ...running, running: false }, Date.parse(at(5)))).toEqual({ ...running, running: false });
	});
});

describe('dailySeries', () => {
	it('splits an interval across midnight into the days it ran', () => {
		const late = job({
			job: 'n',
			seconds: 7200,
			cost: 1.44,
			currency: 'GBP',
			intervals: [
				{
					from: new Date(Date.UTC(2026, 9, 20, 23)).toISOString(),
					to: new Date(Date.UTC(2026, 9, 21, 1)).toISOString(),
					seconds: 7200,
					price_per_second: 0.0002,
					factor: 1,
					cost: 1.44
				}
			]
		});
		const days = dailySeries([late], at(0), new Date(Date.UTC(2026, 9, 22)).toISOString(), 'GBP');
		expect(days.map((d) => d.day)).toEqual(['2026-10-20', '2026-10-21']);
		expect(days.map((d) => d.hours)).toEqual([1, 1]);
		expect(days[0]?.cost).toBeCloseTo(0.72, 6);
		expect(dailySeries([late], at(0), new Date(Date.UTC(2026, 9, 22)).toISOString(), 'EUR').every((d) => d.cost === 0)).toBe(true);
	});
});

describe('upsertUsageJob', () => {
	it('replaces a job it has and appends one it has not', () => {
		const a = job({ job: 'a', seconds: 1, cost: 1, currency: 'GBP' });
		const a2 = { ...a, seconds: 2 };
		const b = job({ job: 'b', seconds: 1, cost: 1, currency: 'GBP' });
		expect(upsertUsageJob([a], a2)).toEqual([a2]);
		expect(upsertUsageJob([a], b)).toEqual([a, b]);
	});
});
