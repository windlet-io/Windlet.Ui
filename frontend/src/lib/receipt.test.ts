import { describe, expect, it } from 'vitest';
import type { OfferReceipt } from './apiTypes';
import { atNoPrice, onOwnMachines, orderedAs, ownCard, rateNow, receiptOf, receiptView, sizeOfReceipt, unpricedName } from './receipt';

const ACCEPTED = [
	{ offer: 'rtx-3090', model: 'RTX 3090', price_per_second: 0.00009 },
	{ offer: 'rtx-5090', model: 'RTX 5090', price_per_second: 0.00019 }
];
const QUEUED = { asked: 'cuda-24gb', accepted: ACCEPTED, offer: null, model: null, price_per_second: 0.00019, currency: 'GBP', disk_bytes: null };
const PLACED = { ...QUEUED, offer: 'rtx-3090', model: 'RTX 3090', price_per_second: 0.00009 };

describe('receiptOf', () => {
	it('reads an order by size as it always was', () => {
		expect(receiptOf({ size: 'medium', price_per_second: 0.00011, currency: 'GBP' })).toEqual({ size: 'medium', price_per_second: 0.00011, currency: 'GBP' });
		expect(receiptOf({ size: 'medium', price_per_second: 0.00011, currency: 'GBP', disk_bytes: 5 })).toEqual({ size: 'medium', price_per_second: 0.00011, currency: 'GBP', disk_bytes: 5 });
	});

	it('reads an order by an offer or a filter: what it asked, what it takes, and once placed the offer and model', () => {
		expect(receiptOf(QUEUED)).toEqual({ asked: 'cuda-24gb', accepted: ACCEPTED, offer: null, model: null, price_per_second: 0.00019, currency: 'GBP' });
		expect(receiptOf(PLACED)).toMatchObject({ asked: 'cuda-24gb', offer: 'rtx-3090', model: 'RTX 3090', price_per_second: 0.00009 });
	});

	it('drops an accepted entry it cannot read and keeps the receipt', () => {
		expect(receiptOf({ ...QUEUED, accepted: [...ACCEPTED, { offer: 'x' }, null] })).toMatchObject({ accepted: ACCEPTED });
		expect(receiptOf({ ...QUEUED, accepted: undefined })).toMatchObject({ asked: 'cuda-24gb', accepted: [] });
	});

	it('is none without a price, a currency, or a size or what it asked', () => {
		expect(receiptOf(null)).toBeNull();
		expect(receiptOf({ price_per_second: 0.1, currency: 'GBP' })).toBeNull();
		expect(receiptOf({ ...QUEUED, currency: null })).toBeNull();
		expect(receiptOf({ ...QUEUED, price_per_second: '0.1' })).toBeNull();
	});

	it('gives the size only of an order by size', () => {
		expect(sizeOfReceipt(receiptOf({ size: 'medium', price_per_second: 0.00011, currency: 'GBP' }))).toBe('medium');
		expect(sizeOfReceipt(receiptOf(PLACED))).toBeNull();
		expect(sizeOfReceipt(null)).toBeNull();
	});
});

describe('unpricedName', () => {
	it('names what an order runs on with no price, while nothing is charged', () => {
		expect(unpricedName({ kind: 'size', size: 'medium', perSecond: 0.0001, currency: 'EUR' })).toBe('medium');
		expect(unpricedName({ kind: 'placed', asked: 'offer', model: 'RTX 4090', perHour: 0.4, perSecond: 0.0001, currency: 'EUR' })).toBe('RTX 4090');
		expect(unpricedName({ kind: 'waiting', asked: 'filter', models: ['RTX 4090', 'L40S'], mostPerHour: 1, mostPerSecond: 0.0003, currency: 'EUR' })).toBe('any of RTX 4090, L40S, when placed');
	});
});

describe('receiptView', () => {
	it('shows an order by size by its size and price per second', () => {
		expect(receiptView({ size: 'medium', price_per_second: 0.00011, currency: 'GBP' })).toEqual({ kind: 'size', size: 'medium', perSecond: 0.00011, currency: 'GBP' });
	});

	it('shows a placed order by the model it runs on and its price per hour', () => {
		const view = receiptView(receiptOf(PLACED)!);
		expect(view).toMatchObject({ kind: 'placed', asked: 'cuda-24gb', model: 'RTX 3090', perSecond: 0.00009 });
		expect(view.kind === 'placed' && view.perHour).toBeCloseTo(0.324, 10);
	});

	it('takes the model from what it accepted when the receipt names only the offer', () => {
		expect(receiptView({ ...(receiptOf(PLACED) as OfferReceipt), model: null })).toMatchObject({ kind: 'placed', model: 'RTX 3090' });
	});

	it('shows a queued order by what it takes and the most it may pay', () => {
		const view = receiptView(receiptOf(QUEUED)!);
		expect(view).toMatchObject({ kind: 'waiting', asked: 'cuda-24gb', models: ['RTX 3090', 'RTX 5090'], mostPerSecond: 0.00019 });
		expect(view.kind === 'waiting' && view.mostPerHour).toBeCloseTo(0.684, 10);
	});
});

describe('rateNow', () => {
	it('gives a waiting order the most it may cost, set when placed, and a placed or sized one its price', () => {
		expect(rateNow(QUEUED, false)).toMatch(/^at most .*0\.00019\/s, set when placed$/);
		expect(rateNow(PLACED, true)).toMatch(/^at .*0\.00009\/s$/);
		expect(rateNow(PLACED, false)).toMatch(/^from its start, at .*0\.00009\/s$/);
		expect(rateNow({ size: 'small', price_per_second: 0.00011, currency: 'GBP' }, true)).toMatch(/^at .*0\.00011\/s$/);
	});
});

describe('an order on its own machines', () => {
	const OWN = { asked: 'own', accepted: [{ offer: 'own', model: 'NVIDIA GeForce RTX 5090', price_per_second: 0 }], offer: 'own', model: 'NVIDIA GeForce RTX 5090', price_per_second: 0, currency: 'EUR' };

	it('says an order by model runs on its own machines, and only that one, since a price of 0 alone does not say whose machine it is', () => {
		expect(onOwnMachines(OWN)).toBe(true);
		expect(onOwnMachines({ ...PLACED, price_per_second: 0 })).toBe(false);
		expect(onOwnMachines({ size: 'small', price_per_second: 0, currency: 'EUR' })).toBe(false);
		expect(rateNow(OWN, true)).toBe('at no price: it runs on your own machines');
	});

	it('names the card of an order by model whether it waits or was placed', () => {
		expect(ownCard(OWN)).toBe('NVIDIA GeForce RTX 5090');
		const queued = { ...OWN, offer: null, model: null };
		expect(receiptView(queued).kind).toBe('waiting');
		expect(onOwnMachines(queued)).toBe(true);
		expect(ownCard(queued)).toBe('NVIDIA GeForce RTX 5090');
		expect(ownCard({ ...queued, accepted: [] })).toBeNull();
		expect(rateNow(queued, false)).toBe('at no price: it runs on your own machines');
		expect(ownCard(PLACED)).toBeNull();
	});

	it('names no price for an order placed at none, by an offer or a size, and still names the most a waiting order may cost', () => {
		expect(atNoPrice({ ...PLACED, price_per_second: 0 })).toBe(true);
		expect(atNoPrice({ size: 'small', price_per_second: 0, currency: 'EUR' })).toBe(true);
		expect(atNoPrice(PLACED)).toBe(false);
		expect(atNoPrice({ ...QUEUED, price_per_second: 0 })).toBe(false);
		expect(rateNow({ ...PLACED, price_per_second: 0 }, true)).toBe('at no price');
	});
});

describe('orderedAs', () => {
	it('is the size an order named, or what it asked', () => {
		expect(orderedAs({ size: 'medium', asked: null, receipt: null })).toBe('medium');
		expect(orderedAs({ size: null, asked: 'rtx-5090', receipt: null })).toBe('rtx-5090');
		expect(orderedAs({ size: null, receipt: receiptOf(QUEUED) })).toBe('cuda-24gb');
		expect(orderedAs({ size: null, receipt: null })).toBeNull();
	});
});
