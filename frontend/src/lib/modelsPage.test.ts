import { describe, expect, it } from 'vitest';
import type { AccountModel, ModelResults } from './apiTypes';
import { canAddTag, chipsOf, emptyOf, folderOf, imageOf, noResultsOf, resultsFromOf, isModelPrefix, isModelTag, labelsOf, listingOf, modelResultsUrl, modelsQuery, showsUnder, placeOf, tagOf, tagsAcross, withMore, withRow, withTag } from './modelsPage';

const ORDER = '3f2a0c1e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';

function model(over: Partial<AccountModel>): AccountModel {
	return {
		model: `orders/${ORDER}/peft-epoch-1/`,
		kind: 'order',
		order: ORDER,
		name: 'train.jsonl',
		named: 'made',
		tags: [],
		stored_at: '2026-12-10T10:00:00Z',
		expires_at: null,
		expiry: 'platform',
		has_results: false,
		files_truncated: false,
		...over
	};
}

describe('the models page (Windlet.Ui#276)', () => {
	it('lists a hidden model only under hidden, and keeps hidden out of the tags a row shows', () => {
		const row = (tags: string[]) => ({ model: 'models/a/', kind: 'upload' as const, order: null, name: 'a', named: 'made' as const, tags, stored_at: '', expires_at: null, expiry: 'platform' as const, has_results: false, files_truncated: false });
		expect(showsUnder(row(['v5']), null)).toBe(true);
		expect(showsUnder(row(['hidden', 'v5']), null)).toBe(false);
		expect(showsUnder(row(['hidden', 'v5']), 'v5')).toBe(false);
		expect(showsUnder(row(['hidden', 'v5']), 'hidden')).toBe(true);
		expect(showsUnder(row(['v5']), 'hidden')).toBe(false);
		expect(labelsOf(row(['hidden', 'v5']))).toEqual(['v5']);
	});

	it('takes a 16th tag but not a 17th, hidden aside, and hidden always', () => {
		const row = (tags: string[]) => ({ model: 'models/a/', kind: 'upload' as const, order: null, name: 'a', named: 'made' as const, tags, stored_at: '', expires_at: null, expiry: 'platform' as const, has_results: false, files_truncated: false });
		const labels = (n: number) => Array.from({ length: n }, (_, i) => `t${i}`);
		expect(canAddTag(row(labels(15)))).toBe(true);
		expect(canAddTag(row([...labels(15), 'hidden']))).toBe(true);
		expect(canAddTag(row(labels(16)))).toBe(false);
		expect(canAddTag(row([...labels(16), 'hidden']), 'x')).toBe(false);
		expect(canAddTag(row(labels(16)), 'hidden')).toBe(true);
		expect(canAddTag(row(labels(16)), 't3')).toBe(true);
	});

	it('says why the list is empty: every model hidden, none hidden, none of a tag, or none yet', () => {
		expect(emptyOf(null, ['hidden', 'v5']).title).toBe('Every model is hidden');
		expect(emptyOf(null, ['v5']).title).toBe('No models yet');
		expect(emptyOf(null, []).title).toBe('No models yet');
		expect(emptyOf('hidden', ['hidden']).title).toBe('No hidden models');
		expect(emptyOf('v5', ['hidden', 'v5']).title).toBe('No models tagged v5');
	});

	it("reads a model's results by its prefix, encoded", () => {
		expect(modelResultsUrl('/accounts/me/models/results', 'models/a b/')).toBe('/accounts/me/models/results?model=models%2Fa%20b%2F');
	});

	it('takes a tag as the platform does: lowercase, 1 to 32 of a-z, 0-9, . _ and -, and no key=value', () => {
		expect(['synion', 'v5', 'candidate', 'a.b_c-d', 'a'.repeat(32)].every(isModelTag)).toBe(true);
		expect(['', 'V5', 'a=b', 'a:b', 'with space', 'a'.repeat(33), 5, null].some(isModelTag)).toBe(false);
		expect(tagOf('  V5 ')).toBe('v5');
	});

	it('takes a model by its prefix: relative, ending in /, with no empty, . or .. part', () => {
		expect(['orders/x/', `orders/${ORDER}/peft/`, 'models/synion/x/'].every(isModelPrefix)).toBe(true);
		expect(['models/x', '/models/x/', 'models//x/', 'models/./x/', 'models/../x/', 'models\\x/', '/', 'a'.repeat(1101) + '/', 1].some(isModelPrefix)).toBe(false);
	});

	it("says where a model is, and reads an image of its results inside its own folder only", () => {
		const trained = model({});
		const root = model({ model: `orders/${ORDER}/` });
		const uploaded = model({ model: 'models/synion/x/', kind: 'upload', order: null });
		expect([folderOf(trained), folderOf(root), folderOf(uploaded)]).toEqual(['peft-epoch-1/', '', 'models/synion/x/']);
		expect([placeOf(trained), placeOf(root), placeOf(uploaded)]).toEqual(['peft-epoch-1/', 'its output', 'models/synion/x/']);
		expect(imageOf(trained, 'loss.png')).toEqual({ order: ORDER, path: 'peft-epoch-1/loss.png' });
		expect(imageOf(root, 'charts/loss.png')).toEqual({ order: ORDER, path: 'charts/loss.png' });
		expect(imageOf(uploaded, 'loss.png')).toEqual({ key: 'models/synion/x/loss.png' });
	});

	it("reads an image of its order's results from the order's output, as the order's page does", () => {
		const trained = model({});
		expect(imageOf(trained, 'loss.png', 'set')).toEqual({ order: ORDER, path: 'loss.png' });
		expect(imageOf(trained, 'loss.png', 'upload')).toEqual({ order: ORDER, path: 'peft-epoch-1/loss.png' });
		expect(imageOf(trained, 'loss.png', 'order')).toEqual({ order: ORDER, path: 'loss.png' });
		expect(imageOf(trained, 'loss.png', 'run')).toEqual({ order: ORDER, path: 'peft-epoch-1/loss.png' });
		expect(imageOf(model({ model: 'models/synion/x/', kind: 'upload', order: null }), 'loss.png', 'upload')).toEqual({ key: 'models/synion/x/loss.png' });
	});

	it('says where the results it shows came from, and how a model has some when it has none', () => {
		const at = '2026-12-10T12:00:00Z';
		const of = (source: ModelResults['source'], set_at: string | null = null): ModelResults => ({ model: 'm/', source, markdown: '# x', set_at, unread: null });
		expect(resultsFromOf(of('set', at), (t) => `at ${t}`)).toBe(`Added to its order at ${at}`);
		expect(resultsFromOf(of('order'), (t) => t)).toBe("The results.md its order's run left at its output's root");
		expect(resultsFromOf(of('run'), (t) => t)).toBe("The results.md the run left in the model's folder");
		expect(resultsFromOf(of('upload'), (t) => t)).toBe("The results.md uploaded into the model's folder");
		expect(noResultsOf(model({}))).toBe(`No results: upload them as orders/${ORDER}/peft-epoch-1/results.md, add them to its order, or have its run write results.md beside the model.`);
		expect(noResultsOf(model({ model: `orders/${ORDER}/` }))).toBe("No results: add them to its order, or have its run write results.md at its output's root.");
		expect(noResultsOf(model({ model: 'models/synion/x/', kind: 'upload', order: null }))).toBe("No results: upload them as results.md into the model's folder.");
	});

	it('lists the tags to filter by, and changes one on a row without reading the list again', () => {
		const rows = [model({ tags: ['v5', 'synion'] }), model({ model: 'models/x/', kind: 'upload', order: null, tags: ['synion'] })];
		expect(tagsAcross(rows, null)).toEqual(['synion', 'v5']);
		expect(tagsAcross([], 'v5')).toEqual(['v5']);
		expect(withTag(rows[0]!, 'candidate', true).tags).toEqual(['candidate', 'synion', 'v5']);
		expect(withTag(rows[0]!, 'v5', false).tags).toEqual(['synion']);
		expect(withTag(rows[0]!, 'v5', true).tags).toEqual(['synion', 'v5']);
	});

	it('asks for a tag and a page by the query string', () => {
		expect(modelsQuery(null, null)).toBe('');
		expect(modelsQuery('v5', null)).toBe('?tag=v5');
		expect(modelsQuery('v5', '2026-12-10T10:00:00.0000000Z|models/x/')).toBe('?tag=v5&after=2026-12-10T10%3A00%3A00.0000000Z%7Cmodels%2Fx%2F');
	});

	it('starts the list again on every read, so a reread after Show more neither keeps old pages nor lists a row twice', () => {
		const a = model({ model: 'models/a/' }), b = model({ model: 'models/b/' }), c = model({ model: 'models/c/' });
		const first = listingOf({ models: [a, b], next: 'cursor-1', tags: [], cut: false }, 1);
		const two = withMore(first, first.of, { models: [b, c], next: null, tags: [], cut: false });
		expect(two.rows.map((m) => m.model)).toEqual(['models/a/', 'models/b/', 'models/c/']);
		expect(two.next).toBeNull();
		const reread = listingOf({ models: [model({ model: 'models/new/' }), a], next: 'cursor-2', tags: [], cut: false }, 2);
		expect(reread.rows.map((m) => m.model)).toEqual(['models/new/', 'models/a/']);
		expect(reread.next).toBe('cursor-2');
		expect(withRow(reread, { ...a, name: 'Mine' }).rows[1]?.name).toBe('Mine');
		expect(withRow(reread, { ...a, name: 'Mine' }).of).toBe(2);
	});

	it('drops a page asked for before the list was read again or filtered, so another tag never gets its rows', () => {
		const first = listingOf({ models: [model({ model: 'models/a/' })], next: 'cursor-1', tags: [], cut: false }, 1);
		const tagged = listingOf({ models: [model({ model: 'models/v5/' })], next: null, tags: [], cut: false }, 3);
		expect(withMore(tagged, first.of, { models: [model({ model: 'models/untagged/' })], next: 'cursor-2', tags: [], cut: false })).toBe(tagged);
	});

	it('offers every tag of the account as a chip, the one chosen and those added on rows since, not only the rows read', () => {
		expect(chipsOf(['v5', 'synion'], [model({ tags: ['candidate'] })], 'gone')).toEqual(['candidate', 'gone', 'synion', 'v5']);
		expect(chipsOf([], [], null)).toEqual([]);
	});
});
