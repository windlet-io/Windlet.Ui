import { describe, expect, it } from 'vitest';
import type { UsageJob } from './apiTypes';
import { costSoFar, endNote, liveCap, liveUsage, perHour, sumByCurrency } from './numbers';

const at = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 20, h, m)).toISOString();

function job(partial: Partial<UsageJob> & Pick<UsageJob, 'job' | 'seconds' | 'cost' | 'currency'>): UsageJob {
	return {
		order: null,
		cloud: 'windlet',
		peer: null,
		size: 'large',
		started: at(0),
		ended: at(1),
		running: false,
		end_inferred: false,
		cause: null,
		factor: 1,
		held: 0,
		intervals: [],
		...partial
	};
}

describe('what the end of a job says on the bill', () => {
	it('says a job its node ended after its start was not billed, and why', () => {
		expect(endNote({ cause: 'node', end_inferred: true })).toEqual({ label: 'not billed', title: 'Its node ended it after it started: the node was at fault, not the order, so nothing was billed' });
		expect(endNote({ cause: 'node', end_inferred: false })?.label).toBe('not billed');
	});

	it('keeps the inferred end for a lost job the platform did not meter, and says nothing of one that ended on its own', () => {
		expect(endNote({ cause: null, end_inferred: true })).toEqual({ label: 'inferred', title: 'The workload was lost: billed to the last moment it was heard' });
		expect(endNote({ cause: 'job', end_inferred: false })).toBeNull();
		expect(endNote({ cause: 'client', end_inferred: false })).toBeNull();
	});
});

describe('totals', () => {
	const jobs = [
		job({ job: 'a', seconds: 3600, cost: 0.684, currency: 'GBP' }),
		job({ job: 'b', seconds: 1800, cost: 0.198, currency: 'GBP' }),
		job({ job: 'c', seconds: 600, cost: 0.5, currency: 'EUR' })
	];

	it('totals per currency, never across currencies, in code order', () => {
		expect(sumByCurrency(jobs)).toEqual([
			{ currency: 'EUR', seconds: 600, cost: 0.5 },
			{ currency: 'GBP', seconds: 5400, cost: 0.882 }
		]);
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

	it('ticks the cap with the usage: what a running order costs is spent, and comes out of held only as far as that order holds', () => {
		const running = job({
			job: 'r',
			seconds: 60,
			cost: 0.012,
			currency: 'GBP',
			running: true,
			ended: null,
			held: 0.1,
			intervals: [{ from: at(0), to: at(0, 1), seconds: 60, price_per_second: 0.0002, factor: 1, cost: 0.012 }]
		});
		const ended = job({ job: 'e', seconds: 60, cost: 0.5, currency: 'GBP', running: false, ended: at(0, 1), held: 0, intervals: [] });
		const cap = { amount: 10, currency: 'GBP', spent: 0.512, held: 0.1 };
		const later = liveCap(cap, [running, ended], Date.parse(at(0, 2)));
		expect(later.spent).toBeCloseTo(0.524, 6);
		expect(later.held).toBeCloseTo(0.088, 6);
		expect(later.spent + later.held).toBeCloseTo(cap.spent + cap.held, 6);
		const unbounded = liveCap(cap, [{ ...running, job: 'u', held: 0 }], Date.parse(at(0, 2)));
		expect(unbounded.spent).toBeCloseTo(0.524, 6);
		expect(unbounded.held).toBe(0.1);
		const nearlyDone = liveCap(cap, [{ ...running, held: 0.005 }], Date.parse(at(0, 2)));
		expect(nearlyDone.spent).toBeCloseTo(0.524, 6);
		expect(nearlyDone.held).toBeCloseTo(0.095, 6);
		expect(liveCap(cap, [running], Date.parse(at(0, 1)))).toBe(cap);
		expect(liveCap(cap, [{ ...running, currency: 'EUR' }], Date.parse(at(0, 2)))).toBe(cap);
	});
});
