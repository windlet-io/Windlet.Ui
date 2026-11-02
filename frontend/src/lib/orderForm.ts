import type { OrderTemplate, Size } from './apiTypes';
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

export type OwnField = 'image' | 'command';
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
	return null;
}
