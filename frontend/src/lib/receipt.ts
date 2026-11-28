import type { AcceptedOffer, Order, Receipt } from './apiTypes';
import { formatPrice } from './format';
import { perHour } from './numbers';

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function acceptedOf(v: unknown): AcceptedOffer | null {
	if (!v || typeof v !== 'object') return null;
	const a = v as Record<string, unknown>;
	const offer = str(a.offer);
	const price = num(a.price_per_second);
	return offer !== null && price !== null ? { offer, model: str(a.model), price_per_second: price } : null;
}

export function receiptOf(v: unknown): Receipt | null {
	if (!v || typeof v !== 'object') return null;
	const r = v as Record<string, unknown>;
	const price = num(r.price_per_second);
	const currency = str(r.currency);
	if (price === null || currency === null) return null;
	const disk = num(r.disk_bytes);
	const withDisk = disk !== null ? { disk_bytes: disk } : {};
	const asked = str(r.asked);
	if (asked !== null) {
		const accepted = Array.isArray(r.accepted) ? r.accepted.flatMap((a) => acceptedOf(a) ?? []) : [];
		return { asked, accepted, offer: str(r.offer), model: str(r.model), price_per_second: price, currency, ...withDisk };
	}
	const size = str(r.size);
	return size !== null ? { size, price_per_second: price, currency, ...withDisk } : null;
}

export function sizeOfReceipt(r: Receipt | null): string | null {
	return r && 'size' in r ? r.size : null;
}

export type ReceiptView =
	| { kind: 'size'; size: string; perSecond: number; currency: string }
	| { kind: 'placed'; asked: string; model: string; perHour: number; perSecond: number; currency: string }
	| { kind: 'waiting'; asked: string; models: string[]; mostPerHour: number; mostPerSecond: number; currency: string };

export function unpricedName(view: ReceiptView): string {
	if (view.kind === 'size') return view.size;
	if (view.kind === 'placed') return view.model;
	return `any of ${view.models.join(', ')}, when placed`;
}

export function receiptView(r: Receipt): ReceiptView {
	if ('size' in r) return { kind: 'size', size: r.size, perSecond: r.price_per_second, currency: r.currency };
	const model = r.model ?? (r.offer ? (r.accepted.find((a) => a.offer === r.offer)?.model ?? r.offer) : null);
	if (model !== null) return { kind: 'placed', asked: r.asked, model, perHour: perHour(r.price_per_second), perSecond: r.price_per_second, currency: r.currency };
	return {
		kind: 'waiting',
		asked: r.asked,
		models: r.accepted.map((a) => a.model ?? a.offer),
		mostPerHour: perHour(r.price_per_second),
		mostPerSecond: r.price_per_second,
		currency: r.currency
	};
}

const OWN = 'own';

export function onOwnMachines(r: Receipt): boolean {
	return 'asked' in r && r.asked === OWN;
}

export function ownCard(r: Receipt): string | null {
	if (!onOwnMachines(r)) return null;
	const view = receiptView(r);
	if (view.kind === 'placed') return view.model;
	return view.kind === 'waiting' ? view.models.join(', ') || null : null;
}

export function atNoPrice(r: Receipt): boolean {
	return r.price_per_second === 0 && receiptView(r).kind !== 'waiting';
}

export function rateNow(r: Receipt, started: boolean, machines = 'your own machines'): string {
	if (onOwnMachines(r)) return `at no price: it runs on ${machines}`;
	if (atNoPrice(r)) return 'at no price';
	const price = `${formatPrice(r.price_per_second, r.currency)}/s`;
	if (receiptView(r).kind === 'waiting') return `at most ${price}, set when placed`;
	return `${started ? 'at' : 'from its start, at'} ${price}`;
}

export function orderedAs(o: Pick<Order, 'size' | 'asked' | 'receipt'>): string | null {
	if (o.size) return o.size;
	if (o.asked) return o.asked;
	if (o.receipt && 'asked' in o.receipt) return o.receipt.asked;
	return sizeOfReceipt(o.receipt);
}
