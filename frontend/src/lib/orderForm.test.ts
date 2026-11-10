import { describe, expect, it } from 'vitest';
import type { Filter, Offer, Size } from './apiTypes';
import type { PickTarget } from './catalogue';
import { capPrices, cheapestAbove, refusedMost, checkMost, checkOwn, deadlineFor, fieldOfRefusal, highestPrice, mostItCosts, mostPerSecondFor, mostPerSecondOf, pickable, runJobBody, splitCommand, templateFits, templateFitsTarget, readsNoFile } from './orderForm';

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
const OWN_CARD = { model: 'NVIDIA H100 80GB HBM3', memory_bytes: 80 * GB, compute: { api: 'cuda' }, disk_bytes: null, devices: 1, devices_free: 1 };
const byModel: PickTarget = { kind: 'model', model: OWN_CARD };

describe('the run-job an order form sends', () => {
	const run = { image: 'busybox', args: ['echo', 'hi'], deadlineSeconds: 300 };

	it('names the size, the offer or the filter picked, and nothing else to run on', () => {
		expect(runJobBody({ kind: 'size', id: 'medium' }, run, null)).toEqual({ action: 'run-job', size: 'medium', ...run });
		expect(runJobBody({ kind: 'offer', id: 'rtx-4090' }, run, null)).toEqual({ action: 'run-job', offer: 'rtx-4090', ...run });
		expect(runJobBody({ kind: 'filter', id: 'cuda-24gb' }, run, null)).toEqual({ action: 'run-job', filter: 'cuda-24gb', ...run });
		expect(runJobBody({ kind: 'model', id: 'NVIDIA H100 80GB HBM3' }, run, null)).toEqual({ action: 'run-job', model: 'NVIDIA H100 80GB HBM3', ...run });
	});

	it('sends the most per hour as the most a second may cost, for an offer or a filter only', () => {
		expect(runJobBody({ kind: 'filter', id: 'cuda-24gb' }, run, 0.0002)).toEqual({ action: 'run-job', filter: 'cuda-24gb', ...run, maxPricePerSecond: 0.0002 });
		expect(runJobBody({ kind: 'offer', id: 'rtx-4090' }, run, 0)).toMatchObject({ maxPricePerSecond: 0 });
		expect(runJobBody({ kind: 'size', id: 'medium' }, run, 0.0002)).not.toHaveProperty('maxPricePerSecond');
		expect(runJobBody({ kind: 'model', id: 'NVIDIA H100 80GB HBM3' }, run, 0.0002)).not.toHaveProperty('maxPricePerSecond');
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

	it('names the cheapest card a refused cap missed only when that card is dearer than the cap typed', () => {
		const prices = [
			{ price_per_second: 0.0001, price_per_hour: 0.36 },
			{ price_per_second: 0.00008, price_per_hour: 0.288 }
		];
		expect(cheapestAbove('0.10', prices)).toBe(0.288);
		expect(cheapestAbove('0,2', prices)).toBe(0.288);
		expect(cheapestAbove('0.288', prices)).toBeNull();
		expect(cheapestAbove('0.30', prices)).toBeNull();
		expect(cheapestAbove('abc', prices)).toBeNull();
		expect(cheapestAbove('0.10', [])).toBeNull();
	});

	it("answers a refused cap with the cheapest card when the menu shows it dearer, and with the API's own words otherwise", () => {
		const prices = [{ price_per_second: 0.00008, price_per_hour: 0.288 }];
		const api = 'MaxPricePerSecond 0.0001 is under every accepted offer: the cheapest is 0.0001 a second. Raise MaxPricePerSecond, or order a cheaper offer.';
		expect(refusedMost(api, '0.10', prices, 'EUR')).toMatch(/^No card it takes is offered at or under that: the cheapest is .*0\.288 per hour\.$/);
		for (const typed of ['0.30', '0.288', '', 'abc']) expect(refusedMost(api, typed, prices, 'EUR')).toBe(api);
		expect(refusedMost(api, '0.10', [], 'EUR')).toBe(api);
	});

	it('caps what an order may cost at the highest price it may pay', () => {
		expect(highestPrice(bySize, null)).toBe(0.00011);
		expect(highestPrice(byOffer, null)).toBe(0.00013);
		expect(highestPrice(byFilter, null)).toBe(0.0006);
		expect(highestPrice(byFilter, 0.0002)).toBe(0.0002);
		expect(highestPrice(byOffer, 0.0002)).toBe(0.00013);
		expect(highestPrice(byModel, null)).toBe(0);
		expect(highestPrice(byModel, 0.0002)).toBe(0);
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

	it("fits a template to an own card by its memory and compute, and keeps one whose size no priced menu lists, since an order by model names no size", () => {
		expect(templateFitsTarget({ size: 'large' }, byModel, SIZES)).toBe(true);
		expect(templateFitsTarget({ size: 'large' }, { kind: 'model', model: { ...OWN_CARD, memory_bytes: 16 * GB } }, SIZES)).toBe(false);
		expect(templateFitsTarget({ size: 'medium' }, byModel, [])).toBe(true);
		expect(templateFitsTarget({ size: 'medium' }, byOffer, [])).toBe(false);
	});
});

describe('the most per hour against the prices a pick takes', () => {
	const at = (pps: number) => ({ price_per_second: pps, price_per_hour: Math.round(pps * 3600 * 1e6) / 1e6 });
	const odd = at(0.00012345678);

	it('takes an offer at the hourly price shown for it, though that rounds under its price a second', () => {
		const typed = String(odd.price_per_hour);
		expect(mostPerSecondOf(typed)!).toBeLessThan(odd.price_per_second);
		expect(mostPerSecondFor(typed, [odd])).toBe(odd.price_per_second);
	});

	it('leaves out an offer dearer than the most, and reads nothing that is not a price', () => {
		expect(mostPerSecondFor('0.30', [at(0.0002)])).toBe(mostPerSecondOf('0.30'));
		expect(mostPerSecondFor('cheap', [odd])).toBeNull();
	});

	it("names a filter's offers from the menu and the cheapest of them an hour", () => {
		const filter = { kind: 'filter', filter: { offers: ['rtx-3090', 'rtx-4090'] } } as unknown as PickTarget;
		const offers = [
			{ id: 'rtx-4090', ...at(0.00011) },
			{ id: 'rtx-5090', ...at(0.00019) },
			{ id: 'rtx-3090', ...at(0.00008) }
		] as unknown as Offer[];
		expect(capPrices(filter, offers).map((o) => (o as Offer).id)).toEqual(['rtx-4090', 'rtx-3090']);
		expect(cheapestAbove('0.1', capPrices(filter, offers))).toBe(0.288);
	});
});

describe('the templates the order form offers', () => {
	it('leave out one that reads a file, since the form sends no Inputs: the Playground orders it', () => {
		const input = { flag: '--data', title: 'Text', description: 'What.', type: 'input' as const, default: '/input/a.txt', min: null, max: null };
		const steps = { flag: '--steps', title: 'Steps', description: 'How long.', type: 'integer' as const, default: '5', min: 1, max: 10 };
		expect(readsNoFile({})).toBe(true);
		expect(readsNoFile({ arguments: [steps] })).toBe(true);
		expect(readsNoFile({ arguments: [steps, input] })).toBe(false);
	});
});
