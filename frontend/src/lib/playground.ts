import type { OrderTemplate, OwnModel, StoredObject, TemplateArgument, TemplateExample } from './apiTypes';
import { formatLocale, formatNumber } from './format';

export const INPUT_ROOT = '/input/';
export const OWN_PREFIX = 'playground/';
export const OWN_FILE_MAX = 1024 ** 3;
const KEY_MAX = 256;
const KEY_SEGMENTS = 32;
const KEY = /^[A-Za-z0-9._/-]+$/;
const INTEGER = /^-?[0-9]+$/;
const NUMBER = /^-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?$/;
const TEXT_MAX = 1024;

export type InputChoice = { kind: 'example' } | { kind: 'own'; file: File | null };

export function playable(templates: OrderTemplate[]): OrderTemplate[] {
	return templates.filter((t) => !t.memory_bytes && (t.arguments?.length ?? 0) > 0);
}

export function isStorageKey(key: string): boolean {
	if (key.length === 0 || new TextEncoder().encode(key).length > KEY_MAX || !KEY.test(key)) return false;
	const segments = key.split('/');
	return segments.length <= KEY_SEGMENTS && segments.every((s) => s !== '' && s !== '.' && s !== '..') && segments[0] !== 'orders';
}

export const MODEL_RESULTS_MAX = 256 * 1024;
const MODEL_RESULTS = /^orders\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/.+\/results\.md$/;

export function isModelResultsKey(key: string): boolean {
	if (!MODEL_RESULTS.test(key) || new TextEncoder().encode(key).length > KEY_MAX || !KEY.test(key)) return false;
	const segments = key.split('/');
	return segments.length <= KEY_SEGMENTS && segments.every((s) => s !== '' && s !== '.' && s !== '..');
}

export function inputKeyOf(value: string): string | null {
	if (!value.startsWith(INPUT_ROOT)) return null;
	const key = value.slice(INPUT_ROOT.length);
	return isStorageKey(key) ? key : null;
}

export function ownKeyOf(fileName: string, prefix = OWN_PREFIX): string | null {
	const base = fileName.split(/[\\/]/).pop() ?? '';
	const clean = base
		.normalize('NFKD')
		.replace(/[^A-Za-z0-9._-]+/g, '-')
		.replace(/^[-.]+|-+$/g, '')
		.slice(0, KEY_MAX - prefix.length);
	const key = `${prefix}${clean}`;
	return clean && isStorageKey(key) ? key : null;
}

export function defaultsOf(template: OrderTemplate): Record<string, string> {
	return Object.fromEntries((template.arguments ?? []).map((a) => [a.flag, a.default]));
}

export function argsWith(template: OrderTemplate, values: Record<string, string>): string[] {
	const args = [...template.args];
	for (const a of template.arguments ?? []) {
		const at = args.indexOf(a.flag);
		const value = values[a.flag];
		if (at >= 0 && at + 1 < args.length && value !== undefined) args[at + 1] = value;
	}
	return args;
}

export function runJobOf(template: OrderTemplate, model: string, args: string[], inputs: string[]) {
	const disk = template.disk_bytes;
	return {
		action: 'run-job' as const,
		model,
		image: template.image,
		args,
		inputs,
		deadlineSeconds: template.deadline_seconds,
		...(typeof disk === 'number' ? { diskBytes: disk } : {})
	};
}

export function valueFault(argument: TemplateArgument, value: string): string | null {
	if (argument.type === 'input') return inputKeyOf(value) ? null : `${argument.title} is a file of your storage.`;
	if (argument.type === 'choice') return (argument.choices ?? []).includes(value) ? null : `${argument.title} is one of ${(argument.choices ?? []).join(', ')}.`;
	if (argument.type === 'text') return value.length > 0 && value.length <= TEXT_MAX && value.isWellFormed() && !value.startsWith('-') ? null : `${argument.title} is some text, at most ${TEXT_MAX} characters, not starting with -.`;
	const shape = argument.type === 'integer' ? INTEGER : NUMBER;
	const number = Number(value);
	const range = argument.min !== null && argument.max !== null ? ` from ${argument.min} to ${argument.max}` : '';
	const what = argument.type === 'integer' ? 'a whole number' : 'a number';
	if (!shape.test(value) || !Number.isFinite(number)) return `${argument.title} is ${what}${range}.`;
	if ((argument.min !== null && number < argument.min) || (argument.max !== null && number > argument.max)) return `${argument.title} is ${what}${range}.`;
	return null;
}

export function rangeOf(argument: TemplateArgument, locale = formatLocale()): string | null {
	if (argument.min === null || argument.max === null) return null;
	const show = (n: number) => (argument.type === 'integer' ? formatNumber(n, 0, locale) : String(n));
	const from = argument.default === '' || !Number.isFinite(Number(argument.default)) ? '' : `, ${show(Number(argument.default))} to start`;
	return `${show(argument.min)} to ${show(argument.max)}${from}`;
}

export function inputModeOf(argument: Pick<TemplateArgument, 'type'>): 'numeric' | 'decimal' | undefined {
	if (argument.type === 'integer') return 'numeric';
	if (argument.type === 'number') return 'decimal';
	return undefined;
}

const SLIDER_STEPS_LEAST = 50;

export function sliderStep(argument: TemplateArgument): number | null {
	if (argument.type !== 'integer' || argument.min === null || argument.max === null) return null;
	const span = argument.max - argument.min;
	if (span <= 0) return null;
	const from = Number(argument.default) - argument.min;
	const most = span / SLIDER_STEPS_LEAST;
	for (let magnitude = 10 ** Math.floor(Math.log10(Math.max(1, most))); magnitude >= 1; magnitude /= 10) {
		const fits = [5, 2, 1].map((m) => m * magnitude).find((s) => s <= most && span % s === 0 && from % s === 0);
		if (fits) return fits;
	}
	return 1;
}

export const NO_MACHINE_ON = 'No machine here is on just now: bring one on, or back on, from Cards, and its cards show here.';

export function upModels<T extends Pick<OwnModel, 'devices'>>(models: T[]): T[] {
	return models.filter((m) => m.devices > 0);
}

export const NOT_ON_MENU = "This machine's cards are not on the menu just now: they show here once it takes orders again.";

export function modelsOn<T extends Pick<OwnModel, 'model'>>(models: T[], on: string[] | null): T[] {
	return on === null ? models : models.filter((m) => on.includes(m.model));
}

export function cardOf(models: Pick<OwnModel, 'model' | 'devices_free'>[], picked: string): string {
	if (models.some((m) => m.model === picked)) return picked;
	return (models.find((m) => m.devices_free > 0) ?? models[0])?.model ?? '';
}

export function ownKeyClash(own: { flag: string; file: File }[]): string | null {
	const seen = new Map<string, File>();
	for (const { flag, file } of own) {
		const key = ownKeyOf(file.name);
		if (!key) continue;
		const first = seen.get(key);
		if (first && first !== file) return flag;
		seen.set(key, file);
	}
	return null;
}

export function isStored(objects: Pick<StoredObject, 'key' | 'bytes'>[], key: string, bytes: number): boolean {
	return objects.some((o) => o.key === key && o.bytes === bytes);
}

export function hexOf(digest: ArrayBuffer): string {
	return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function exampleFault(example: TemplateExample, bytes: number, sha256: string): string | null {
	if (bytes !== example.bytes) return `The example came back as ${bytes} bytes, not the ${example.bytes} its template names, so it was not used.`;
	if (sha256 !== example.sha256) return 'The example is not the file its template names: its SHA-256 differs, so it was not used.';
	return null;
}

export function ownFileFault(file: Pick<File, 'name' | 'size'>): string | null {
	if (file.size < 1) return 'That file is empty.';
	if (file.size > OWN_FILE_MAX) return 'Files of up to 1 GiB go up from this page; put a larger one in your storage with request-upload.';
	return ownKeyOf(file.name) ? null : 'Name the file with letters, digits, dots, hyphens or underscores.';
}
