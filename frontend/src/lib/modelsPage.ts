import type { AccountModel, AccountModels, ModelResults } from './apiTypes';

export const MODELS_PAGE = 50;
export const MODEL_PREFIX_MAX = 1100;
export const MODEL_TAGS_MOST = 16;
export const HIDDEN_TAG = 'hidden';
export const TAG_RULE = 'A tag is 1 to 32 of a-z, 0-9, ".", "_" and "-", such as synion, v5 or candidate.';

const TAG = /^[a-z0-9._-]{1,32}$/;
const ORDERS = 'orders/';

export function isModelTag(value: unknown): value is string {
	return typeof value === 'string' && TAG.test(value);
}

export function tagOf(text: string): string {
	return text.trim().toLowerCase();
}

export function isModelPrefix(value: unknown): value is string {
	if (typeof value !== 'string' || value.length < 2 || value.length > MODEL_PREFIX_MAX || !value.endsWith('/')) return false;
	if (/[\\\u0000-\u001f\u007f]/.test(value)) return false;
	return value
		.slice(0, -1)
		.split('/')
		.every((s) => s !== '' && s !== '.' && s !== '..');
}

export function folderOf(model: AccountModel): string {
	if (model.kind !== 'order' || model.order === null) return model.model;
	return model.model.slice(`${ORDERS}${model.order}/`.length);
}

export function placeOf(model: AccountModel): string {
	const folder = folderOf(model);
	if (model.kind === 'upload') return model.model;
	return folder.length === 0 ? 'its output' : folder;
}

export type ModelImage = { order: string; path: string } | { key: string };

export function imageOf(model: AccountModel, file: string, source: ModelResults['source'] = null): ModelImage {
	if (model.kind !== 'order' || model.order === null) return { key: `${model.model}${file}` };
	return { order: model.order, path: source === 'set' || source === 'order' ? file : `${folderOf(model)}${file}` };
}

export function resultsFromOf(results: ModelResults, timeOf: (at: string) => string): string {
	switch (results.source) {
		case 'set':
			return `Added to its order${results.set_at ? ` ${timeOf(results.set_at)}` : ''}`;
		case 'order':
			return "The results.md its order's run left at its output's root";
		case 'upload':
			return "The results.md uploaded into the model's folder";
		default:
			return "The results.md the run left in the model's folder";
	}
}

export function noResultsOf(model: AccountModel): string {
	if (model.kind === 'upload') return "No results: upload them as results.md into the model's folder.";
	if (folderOf(model).length === 0) return 'No results: add them to its order, or have its run write results.md at its output\'s root.';
	return `No results: upload them as ${model.model}results.md, add them to its order, or have its run write results.md beside the model.`;
}

export function tagsAcross(models: AccountModel[], chosen: string | null): string[] {
	const all = new Set(models.flatMap((m) => m.tags));
	if (chosen) all.add(chosen);
	return [...all].sort();
}

export function withTag(model: AccountModel, tag: string, held: boolean): AccountModel {
	const tags = model.tags.filter((t) => t !== tag);
	return { ...model, tags: held ? [...tags, tag].sort() : tags };
}

export function modelsQuery(tag: string | null, after: string | null): string {
	const q = new URLSearchParams();
	if (tag) q.set('tag', tag);
	if (after) q.set('after', after);
	const s = q.toString();
	return s ? `?${s}` : '';
}

export interface Listing {
	rows: AccountModel[];
	next: string | null;
	of: number;
}

export function modelResultsUrl(path: string, model: string): string {
	return `${path}?model=${encodeURIComponent(model)}`;
}

export function listingOf(data: AccountModels, of: number): Listing {
	return { rows: data.models, next: data.next, of };
}

export function chipsOf(known: string[], rows: AccountModel[], chosen: string | null): string[] {
	return [...new Set([...known, ...tagsAcross(rows, chosen)])].sort();
}

export function withMore(listing: Listing, of: number, page: AccountModels): Listing {
	if (listing.of !== of) return listing;
	const shown = new Set(listing.rows.map((m) => m.model));
	return { rows: [...listing.rows, ...page.models.filter((m) => !shown.has(m.model))], next: page.next, of };
}

export function showsUnder(model: AccountModel, tag: string | null): boolean {
	const hidden = model.tags.includes(HIDDEN_TAG);
	return tag === null ? !hidden : model.tags.includes(tag) && (tag === HIDDEN_TAG || !hidden);
}

export function emptyOf(tag: string | null, chips: string[]): { title: string; description: string } {
	if (tag === HIDDEN_TAG) return { title: 'No hidden models', description: 'A model you hide leaves the list and waits here, to show again.' };
	if (tag) return { title: `No models tagged ${tag}`, description: 'Tag one from the full list.' };
	if (chips.includes(HIDDEN_TAG)) return { title: 'Every model is hidden', description: 'Hidden lists them, each with Unhide to show it again.' };
	return { title: 'No models yet', description: 'An order that writes a model to /output lists it here once its output is stored, and so does a folder uploaded under models/ holding one, or a results.md.' };
}

export function canAddTag(model: AccountModel, tag?: string): boolean {
	return tag === HIDDEN_TAG || (tag !== undefined && model.tags.includes(tag)) || labelsOf(model).length < MODEL_TAGS_MOST;
}

export function labelsOf(model: AccountModel): string[] {
	return model.tags.filter((t) => t !== HIDDEN_TAG);
}

export function withRow(listing: Listing, model: AccountModel): Listing {
	return { ...listing, rows: listing.rows.map((m) => (m.model === model.model ? model : m)) };
}
