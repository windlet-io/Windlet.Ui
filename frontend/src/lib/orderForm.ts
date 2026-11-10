import type { Offer, OrderTemplate, Size } from './apiTypes';
import type { OrderPick, PickTarget } from './catalogue';
import { formatPrice } from './format';
import { sizeNow } from './menu';

export const SIZE_DRAG_TYPE = 'application/x-windlet-size';

export const DEADLINES = [
	{ seconds: 300, label: '5 min' },
	{ seconds: 1800, label: '30 min' },
	{ seconds: 3600, label: '1 h' },
	{ seconds: 14400, label: '4 h' },
	{ seconds: 43200, label: '12 h' }
] as const;

export function pickable(size: Pick<Size, 'offered' | 'available_now'>): boolean {
	return sizeNow(size) !== 'not-offered';
}

export function deadlineFor(seconds: number): number {
	return (DEADLINES.find((d) => d.seconds >= seconds) ?? DEADLINES[DEADLINES.length - 1]!).seconds;
}

export function templateFits(template: Pick<OrderTemplate, 'size'>, size: string, sizes: Pick<Size, 'name'>[]): boolean {
	if (!template.size) return true;
	const needs = sizes.findIndex((s) => s.name === template.size);
	const has = sizes.findIndex((s) => s.name === size);
	return needs >= 0 && has >= needs;
}

export function readsNoFile(template: Pick<OrderTemplate, 'arguments'>): boolean {
	return !(template.arguments ?? []).some((a) => a.type === 'input');
}

export function templateFitsTarget(template: Pick<OrderTemplate, 'size'>, target: PickTarget, sizes: Pick<Size, 'name' | 'memory_bytes' | 'compute'>[]): boolean {
	if (target.kind === 'size') return templateFits(template, target.size.name, sizes);
	if (!template.size) return true;
	const needs = sizes.find((s) => s.name === template.size);
	if (!needs) return target.kind === 'model';
	const floors = target.kind === 'offer' ? target.offer : target.kind === 'model' ? target.model : target.filter;
	return floors.memory_bytes >= needs.memory_bytes && floors.compute.api === needs.compute.api;
}

export function splitCommand(line: string): string[] | null {
	const args: string[] = [];
	let arg: string | null = null;
	let quote = '';
	for (let i = 0; i < line.length; i++) {
		const c = line[i] as string;
		if (quote) {
			if (c === quote) quote = '';
			else if (c === '\\' && quote === '"' && (line[i + 1] === '"' || line[i + 1] === '\\')) arg += line[++i] as string;
			else arg += c;
		} else if (c === '"' || c === "'") {
			quote = c;
			arg ??= '';
		} else if (c === '\\' && i + 1 < line.length) {
			arg = (arg ?? '') + (line[++i] as string);
		} else if (/\s/.test(c)) {
			if (arg !== null) args.push(arg);
			arg = null;
		} else {
			arg = (arg ?? '') + c;
		}
	}
	if (quote) return null;
	if (arg !== null) args.push(arg);
	return args;
}

export function mostItCosts(size: Pick<Size, 'price_per_second'>, seconds: number): number {
	return size.price_per_second * seconds;
}

export function highestPrice(target: PickTarget, mostPerSecond: number | null): number {
	if (target.kind === 'model') return 0;
	const price = target.kind === 'size' ? target.size.price_per_second : target.kind === 'offer' ? target.offer.price_per_second : (target.filter.price_per_second?.high ?? 0);
	return mostPerSecond === null ? price : Math.min(price, mostPerSecond);
}

const PRICE = /^(\d+\.?\d*|\.\d+)$/;

export function mostPerSecondOf(perHour: string): number | null {
	const text = perHour.trim().replace(',', '.');
	if (!PRICE.test(text)) return null;
	const hour = Number(text);
	return Number.isFinite(hour) ? Number((hour / 3600).toPrecision(12)) : null;
}

export type CapPrice = Pick<Offer, 'price_per_second' | 'price_per_hour'>;

export function capPrices(target: PickTarget, offers: Offer[]): CapPrice[] {
	if (target.kind === 'offer') return [target.offer];
	if (target.kind === 'filter') return offers.filter((o) => target.filter.offers.includes(o.id));
	return [];
}

export function mostPerSecondFor(perHour: string, prices: CapPrice[]): number | null {
	const most = mostPerSecondOf(perHour);
	if (most === null) return null;
	const hour = Number(perHour.trim().replace(',', '.'));
	return prices.reduce((m, p) => (p.price_per_hour <= hour ? Math.max(m, p.price_per_second) : m), most);
}

export function cheapestAbove(perHour: string, prices: CapPrice[]): number | null {
	if (!prices.length || mostPerSecondOf(perHour) === null) return null;
	const cheapest = Math.min(...prices.map((p) => p.price_per_hour));
	return cheapest > Number(perHour.trim().replace(',', '.')) ? cheapest : null;
}

export function refusedMost(message: string, perHour: string, prices: CapPrice[], currency: string): string {
	const cheapest = cheapestAbove(perHour, prices);
	return cheapest !== null ? `No card it takes is offered at or under that: the cheapest is ${formatPrice(cheapest, currency)} per hour.` : message;
}

export function checkMost(perHour: string): OwnErrors {
	return perHour.trim() && mostPerSecondOf(perHour) === null ? { most: 'Most per hour is a price, 0 or more, such as 0.75.' } : {};
}

export interface RunJobBody {
	action: 'run-job';
	size?: string;
	offer?: string;
	filter?: string;
	model?: string;
	image: string;
	args: string[];
	deadlineSeconds: number;
	maxPricePerSecond?: number;
}

export function runJobBody(pick: OrderPick, run: { image: string; args: string[]; deadlineSeconds: number }, mostPerSecond: number | null): RunJobBody {
	const most = (pick.kind === 'offer' || pick.kind === 'filter') && mostPerSecond !== null ? { maxPricePerSecond: mostPerSecond } : {};
	return { action: 'run-job', [pick.kind]: pick.id, image: run.image, args: run.args, deadlineSeconds: run.deadlineSeconds, ...most };
}

export type OwnField = 'image' | 'command' | 'most';
export type OwnErrors = Partial<Record<OwnField, string>>;

export function checkOwn(image: string, command: string): OwnErrors {
	const errors: OwnErrors = {};
	if (!image.trim()) errors.image = 'Name the image to run.';
	if (splitCommand(command) === null) errors.command = 'A quote is not closed.';
	return errors;
}

export function fieldOfRefusal(message: string): OwnField | null {
	if (/\bImage\b/.test(message)) return 'image';
	if (/\bArgs\b/.test(message)) return 'command';
	if (/\bMaxPricePerSecond\b/.test(message)) return 'most';
	return null;
}
