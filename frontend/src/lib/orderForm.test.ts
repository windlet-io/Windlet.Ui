import { describe, expect, it } from 'vitest';
import type { Filter, Offer, Size } from './apiTypes';
import type { PickTarget } from './catalogue';
import { checkMost, checkOwn, deadlineFor, fieldOfRefusal, highestPrice, mostItCosts, mostPerSecondOf, pickable, runJobBody, splitCommand, templateFits, templateFitsTarget } from './orderForm';

describe('splitCommand', () => {
	it('splits on spaces as a shell would', () => {
		expect(splitCommand('  echo   hello ')).toEqual(['echo', 'hello']);
	});

	it('keeps what is quoted in one argument', () => {
		expect(splitCommand(`python -c "print('hi there')" 'a b' c\\ d`)).toEqual(['python', '-c', "print('hi there')", 'a b', 'c d']);
		expect(splitCommand('say "a \\"b\\" c" ""')).toEqual(['say', 'a "b" c', '']);
	});

	it('is empty for no command, and null for a quote left open', () => {
		expect(splitCommand('   ')).toEqual([]);
		expect(splitCommand('echo "hello')).toBeNull();
	});
});

describe('pickable', () => {
	it('takes a size that can start now or queue, never one not offered', () => {
		expect(pickable({ offered: true, available_now: true })).toBe(true);
		expect(pickable({ offered: true, available_now: false })).toBe(true);
		expect(pickable({ offered: false, available_now: false })).toBe(false);
	});
});

describe('deadlineFor', () => {
	it('takes the first choice that holds the template, and the longest past them all', () => {
		expect(deadlineFor(300)).toBe(300);
		expect(deadlineFor(301)).toBe(1800);
		expect(deadlineFor(90000)).toBe(43200);
	});
});

describe('templateFits', () => {
	const sizes = [{ name: 'small' }, { name: 'medium' }, { name: 'large' }];

	it('takes a template with no size on any, and one with a size on it or a larger', () => {
		expect(templateFits({}, 'small', sizes)).toBe(true);
		expect(templateFits({ size: 'medium' }, 'small', sizes)).toBe(false);
		expect(templateFits({ size: 'medium' }, 'medium', sizes)).toBe(true);
		expect(templateFits({ size: 'medium' }, 'large', sizes)).toBe(true);
	});

	it('refuses a template whose size is off the menu', () => {
		expect(templateFits({ size: 'gone' }, 'large', sizes)).toBe(false);
	});
});

describe('mostItCosts', () => {
	it('is the price per second over the whole deadline', () => {
		expect(mostItCosts({ price_per_second: 0.00004 }, 300)).toBeCloseTo(0.012, 10);
	});
});

describe('checkOwn', () => {
	it('passes an image with or without a command', () => {
		expect(checkOwn('busybox', 'echo hello')).toEqual({});
		expect(checkOwn('busybox', '')).toEqual({});
	});

	it('names each field that is wrong', () => {
		expect(Object.keys(checkOwn(' ', '"')).sort()).toEqual(['command', 'image']);
	});
});

describe('fieldOfRefusal', () => {
	it("finds the field run-job's refusal names, or none", () => {
		expect(fieldOfRefusal('Image does not read as a reference.')).toBe('image');
		expect(fieldOfRefusal('Args pass their bound.')).toBe('command');
		expect(fieldOfRefusal('MaxPricePerSecond leaves no offer: the cheapest is 0.00009.')).toBe('most');
		expect(fieldOfRefusal('The Windlet API did not answer.')).toBeNull();
	});
});

const GB = 1024 ** 3;
const SIZES = [
	{ name: 'small', memory_bytes: 8 * GB, compute: { api: 'cuda' } },
	{ name: 'medium', memory_bytes: 24 * GB, compute: { api: 'cuda' } },
	{ name: 'large', memory_bytes: 32 * GB, compute: { api: 'cuda' } }
];
const OFFER = { id: 'rtx-4090', memory_bytes: 24 * GB, compute: { api: 'cuda', version: '12.4' }, price_per_second: 0.00013 } as Offer;
const FILTER = { id: 'cuda-24gb', memory_bytes: 24 * GB, compute: { api: 'cuda', version: null }, price_per_second: { low: 0.00009, high: 0.0006 } } as Filter;
const byOffer: PickTarget = { kind: 'offer', offer: OFFER };
const byFilter: PickTarget = { kind: 'filter', filter: FILTER, accepts: [] };
const bySize: PickTarget = { kind: 'size', size: { name: 'medium', price_per_second: 0.00011 } as Size };

describe('the run-job an order form sends', () => {
	const run = { image: 'busybox', args: ['echo', 'hi'], deadlineSeconds: 300 };

	it('names the size, the offer or the filter picked, and nothing else to run on', () => {
		expect(runJobBody({ kind: 'size', id: 'medium' }, run, null)).toEqual({ action: 'run-job', size: 'medium', ...run });
		expect(runJobBody({ kind: 'offer', id: 'rtx-4090' }, run, null)).toEqual({ action: 'run-job', offer: 'rtx-4090', ...run });
		expect(runJobBody({ kind: 'filter', id: 'cuda-24gb' }, run, null)).toEqual({ action: 'run-job', filter: 'cuda-24gb', ...run });
	});

	it('sends the most per hour as the most a second may cost, for an offer or a filter only', () => {
		expect(runJobBody({ kind: 'filter', id: 'cuda-24gb' }, run, 0.0002)).toEqual({ action: 'run-job', filter: 'cuda-24gb', ...run, maxPricePerSecond: 0.0002 });
		expect(runJobBody({ kind: 'offer', id: 'rtx-4090' }, run, 0)).toMatchObject({ maxPricePerSecond: 0 });
		expect(runJobBody({ kind: 'size', id: 'medium' }, run, 0.0002)).not.toHaveProperty('maxPricePerSecond');
	});
});

describe('the most per hour', () => {
	it('is a price per hour turned into one per second, a comma read as the decimal point', () => {
		expect(mostPerSecondOf('0.72')).toBe(0.0002);
		expect(mostPerSecondOf(' 0,684 ')).toBe(0.00019);
		expect(mostPerSecondOf('2')).toBeCloseTo(2 / 3600, 12);
		expect(mostPerSecondOf('.36')).toBe(0.0001);
		expect(mostPerSecondOf('0')).toBe(0);
	});

	it('is nothing when left empty, and refused when it is not a price', () => {
		expect(mostPerSecondOf('')).toBeNull();
		expect(checkMost('   ')).toEqual({});
		expect(checkMost('0.5')).toEqual({});
		for (const bad of ['-1', 'abc', '1e3', '£0.50', '1.2.3', 'Infinity']) expect(checkMost(bad).most).toContain('Most per hour');
	});

	it('caps what an order may cost at the highest price it may pay', () => {
		expect(highestPrice(bySize, null)).toBe(0.00011);
		expect(highestPrice(byOffer, null)).toBe(0.00013);
		expect(highestPrice(byFilter, null)).toBe(0.0006);
		expect(highestPrice(byFilter, 0.0002)).toBe(0.0002);
		expect(highestPrice(byOffer, 0.0002)).toBe(0.00013);
	});
});

describe('templateFitsTarget', () => {
	it('fits a template to an offer or a filter whose floors meet its size, and to a size as before', () => {
		expect(templateFitsTarget({ size: 'medium' }, byOffer, SIZES)).toBe(true);
		expect(templateFitsTarget({ size: 'large' }, byOffer, SIZES)).toBe(false);
		expect(templateFitsTarget({ size: 'small' }, byFilter, SIZES)).toBe(true);
		expect(templateFitsTarget({}, byFilter, SIZES)).toBe(true);
		expect(templateFitsTarget({ size: 'gone' }, byOffer, SIZES)).toBe(false);
		expect(templateFitsTarget({ size: 'medium' }, { kind: 'offer', offer: { ...OFFER, compute: { api: 'rocm' } } }, SIZES)).toBe(false);
		expect(templateFitsTarget({ size: 'large' }, bySize, SIZES)).toBe(false);
	});
});
