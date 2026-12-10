import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountModel, AccountModels } from './apiTypes';
import { OwnFetchError } from './fetchOwn';

const calls = vi.hoisted(() => ({ fetched: [] as string[], posted: [] as unknown[] }));
const answers = vi.hoisted(() => ({ fetch: [] as (() => Promise<unknown>)[], post: [] as (() => Promise<unknown>)[] }));

vi.mock('./fetchOwn', async (orig) => ({
	...(await orig<typeof import('./fetchOwn')>()),
	fetchOwn: (path: string) => {
		calls.fetched.push(path);
		const next = answers.fetch.shift();
		return next ? next() : Promise.reject(new Error('no answer queued'));
	},
	postOwn: (_path: string, body: unknown) => {
		calls.posted.push(body);
		const next = answers.post.shift();
		return next ? next() : Promise.resolve({ id: 'c', correlationId: 'c' });
	}
}));
vi.mock('./state/session.svelte', () => ({ recheckSession: () => Promise.resolve() }));

const { ModelsList } = await import('./modelsList.svelte');

const PATH = '/accounts/me/models';

function model(name: string, tags: string[] = []): AccountModel {
	return { model: `models/${name}/`, kind: 'upload', order: null, name, named: 'made', tags, stored_at: '2026-12-10T10:00:00Z', expires_at: null, expiry: 'platform', has_results: false, files_truncated: false };
}

const listed = (models: AccountModel[], next: string | null = null, tags: string[] = [], cut = false): AccountModels => ({ models, next, tags, cut });

function deferred<T>() {
	let resolve!: (value: T) => void, reject!: (err: unknown) => void;
	const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
	return { promise, resolve, reject };
}

beforeEach(() => {
	calls.fetched = [];
	calls.posted = [];
	answers.fetch = [];
	answers.post = [];
});

describe('the models list (Windlet.Ui#276)', () => {
	it('lists only the rows of the tag asked for: a filter clears the list until its own read, and keeps the chips to leave it', () => {
		const list = new ModelsList(() => PATH);
		list.loaded(listed([model('a', ['v5']), model('b')], null, ['synion', 'v5']));
		expect(list.chips).toEqual(['synion', 'v5']);
		expect(list.filter('v5')).toBe(true);
		expect(list.listing).toBeNull();
		expect(list.chips).toEqual(['synion', 'v5']);
		expect(list.query()).toBe('?tag=v5');
		expect(list.filter('v5')).toBe(false);
	});

	it('says when the account holds more than is read at once, so a model may be missing', () => {
		const list = new ModelsList(() => PATH);
		list.loaded(listed([model('a')], null, [], true));
		expect(list.cut).toBe(true);
		list.loaded(listed([model('a')]));
		expect(list.cut).toBe(false);
	});

	it('drops a Show more asked before a filter, its rows, its failure and its Reading…', async () => {
		const list = new ModelsList(() => PATH);
		list.loaded(listed([model('a')], 'cursor-1', []));
		const late = deferred<AccountModels>();
		answers.fetch.push(() => late.promise);
		const asked = list.more();
		expect(list.reading).toBe(true);
		expect(calls.fetched).toEqual([`${PATH}?after=cursor-1`]);
		list.filter('v5');
		list.loaded(listed([model('t', ['v5'])], 'cursor-2', ['v5']));
		expect(list.reading).toBe(false);
		late.reject(new OwnFetchError(503, 'down'));
		await asked;
		expect(list.problem).toBe('');
		expect(list.rows.map((m) => m.name)).toEqual(['t']);
		expect(list.reading).toBe(false);
	});

	it('appends the next page, and says so when it cannot be read, until the next try', async () => {
		const list = new ModelsList(() => PATH);
		list.loaded(listed([model('a')], 'cursor-1'));
		answers.fetch.push(() => Promise.reject(new OwnFetchError(503, 'down')));
		await list.more();
		expect(list.problem).toBe('The next models could not be read. Try again.');
		answers.fetch.push(() => Promise.resolve(listed([model('b')])));
		const again = list.more();
		expect(list.problem).toBe('');
		await again;
		expect(list.rows.map((m) => m.name)).toEqual(['a', 'b']);
		expect(list.listing?.next).toBeNull();
	});

	it("takes a row off a tag's list when the tag is taken off it, and the chip when no model holds it any more", async () => {
		const list = new ModelsList(() => PATH);
		list.filter('v5');
		list.loaded(listed([model('a', ['v5'])], null, ['synion', 'v5']));
		expect(await list.setTag(list.rows[0]!, 'v5', false)).toBe(true);
		expect(calls.posted).toEqual([{ action: 'untag-model', model: 'models/a/', tag: 'v5' }]);
		expect(list.rows).toEqual([]);
		expect(list.known).toEqual(['synion']);
		expect(list.chips).toEqual(['synion', 'v5']);
	});

	it('takes a hidden row off the list and an unhidden one off the hidden list, and shows Hidden as a chip to find them', async () => {
		const list = new ModelsList(() => PATH);
		list.loaded(listed([model('a', ['synion']), model('b')], null, ['synion']));
		expect(await list.setTag(list.rows[0]!, 'hidden', true)).toBe(true);
		expect(calls.posted).toEqual([{ action: 'tag-model', model: 'models/a/', tag: 'hidden' }]);
		expect(list.rows.map((m) => m.model)).toEqual(['models/b/']);
		expect(list.chips).toEqual(['hidden', 'synion']);

		list.filter('hidden');
		list.loaded(listed([model('a', ['hidden', 'synion'])], null, ['hidden', 'synion']));
		expect(await list.setTag(list.rows[0]!, 'hidden', false)).toBe(true);
		expect(list.rows).toEqual([]);
		expect(list.known).toEqual(['synion']);
		expect(list.empty).toBe(true);
	});

	it('keeps a chip a hidden model may still hold when the last row shown loses it', async () => {
		const list = new ModelsList(() => PATH);
		list.loaded(listed([model('a', ['synion'])], null, ['hidden', 'synion']));
		await list.setTag(list.rows[0]!, 'synion', false);
		expect(list.chips).toEqual(['hidden', 'synion']);
	});

	it('hides a model of 16 tags, since hidden is not one of them', async () => {
		const list = new ModelsList(() => PATH);
		const full = Array.from({ length: 16 }, (_, i) => `t${i}`);
		list.loaded(listed([model('a', full)]));
		expect(await list.setTag(list.rows[0]!, 'hidden', true)).toBe(true);
		expect(calls.posted).toEqual([{ action: 'tag-model', model: 'models/a/', tag: 'hidden' }]);
	});

	it('refuses a 17th tag before sending, whether or not the model is hidden', async () => {
		const full = Array.from({ length: 16 }, (_, i) => `t${i}`);
		for (const tags of [full, [...full, 'hidden']]) {
			const list = new ModelsList(() => PATH);
			list.loaded(listed([model('a', tags)]));
			expect(await list.setTag(list.rows[0]!, 'more', true)).toBe(false);
			expect(list.problem).toContain('at most 16 tags');
		}
		expect(calls.posted).toEqual([]);
	});

	it('takes a row hidden under another tag off that tag too', async () => {
		const list = new ModelsList(() => PATH);
		list.filter('synion');
		list.loaded(listed([model('a', ['synion'])], null, ['synion']));
		await list.setTag(list.rows[0]!, 'hidden', true);
		expect(list.rows).toEqual([]);
	});

	it('is empty only when no model is left to read, so a page emptied by untagging still offers the next', async () => {
		const list = new ModelsList(() => PATH);
		list.filter('v5');
		expect(list.empty).toBe(false);
		list.loaded(listed([model('a', ['v5'])], 'cursor-1', ['v5']));
		await list.setTag(list.rows[0]!, 'v5', false);
		expect(list.rows).toEqual([]);
		expect(list.listing?.next).toBe('cursor-1');
		expect(list.empty).toBe(false);
		list.loaded(listed([], null, []));
		expect(list.empty).toBe(true);
	});

	it('keeps a chip when a model it has not read may still hold the tag, and adds one for a tag given', async () => {
		const list = new ModelsList(() => PATH);
		list.loaded(listed([model('a', ['v5'])], 'cursor-1', ['v5']));
		await list.setTag(list.rows[0]!, 'v5', false);
		expect(list.rows[0]?.tags).toEqual([]);
		expect(list.known).toEqual(['v5']);
		await list.setTag(list.rows[0]!, ' Candidate ', true);
		expect(list.rows[0]?.tags).toEqual(['candidate']);
		expect(list.known).toEqual(['candidate', 'v5']);
	});

	it('refuses a tag that is not one before sending, and says why a tag was not saved', async () => {
		const list = new ModelsList(() => PATH);
		list.loaded(listed([model('a')]));
		expect(await list.setTag(list.rows[0]!, 'a=b', true)).toBe(false);
		expect(list.problem).toContain('1 to 32');
		answers.post.push(() => Promise.reject(new OwnFetchError(400, 'Model: the account holds no such model.')));
		expect(await list.setTag(list.rows[0]!, 'v5', true)).toBe(false);
		expect(list.problem).toBe('Model: the account holds no such model.');
		expect(calls.posted).toHaveLength(1);
		expect(list.working).toBeNull();
	});
});
