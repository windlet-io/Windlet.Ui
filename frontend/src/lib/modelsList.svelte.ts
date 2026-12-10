import type { AccountModel, AccountModels, ModelResults } from './apiTypes';
import { fetchOwn, OwnFetchError, postOwn } from './fetchOwn';
import { chipsOf, isModelTag, type Listing, listingOf, MODEL_TAGS_MOST, modelsQuery, TAG_RULE, tagOf, withMore, withRow, withTag } from './modelsPage';
import { recheckSession } from './state/session.svelte';

export function failureOf(err: unknown, fallback: string): string {
	if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
	return err instanceof OwnFetchError && err.status < 500 ? err.message : fallback;
}

export class ModelsList {
	tag = $state<string | null>(null);
	listing = $state<Listing | null>(null);
	known = $state<string[]>([]);
	cut = $state(false);
	problem = $state('');
	working = $state<string | null>(null);
	private readingOf = $state<number | null>(null);
	private reads = 0;

	constructor(private readonly path: () => string) {}

	get rows(): AccountModel[] {
		return this.listing?.rows ?? [];
	}

	get chips(): string[] {
		return chipsOf(this.known, this.rows, this.tag);
	}

	get empty(): boolean {
		return this.listing !== null && this.listing.rows.length === 0 && this.listing.next === null;
	}

	get reading(): boolean {
		return this.listing !== null && this.readingOf === this.listing.of;
	}

	query(): string {
		return modelsQuery(this.tag, null);
	}

	loaded(data: AccountModels): void {
		this.listing = listingOf(data, ++this.reads);
		this.known = data.tags;
		this.cut = data.cut;
	}

	restart(): void {
		this.reads++;
		this.listing = null;
		this.problem = '';
	}

	filter(to: string | null): boolean {
		if (to === this.tag) return false;
		this.tag = to;
		this.restart();
		return true;
	}

	async more(): Promise<void> {
		const listing = this.listing;
		if (!listing?.next || this.reading) return;
		const of = listing.of;
		this.readingOf = of;
		this.problem = '';
		try {
			const page = await fetchOwn<AccountModels>(`${this.path()}${modelsQuery(this.tag, listing.next)}`);
			if (this.listing?.of === of) this.listing = withMore(this.listing, of, page);
		} catch (err) {
			if (this.listing?.of === of) this.problem = failureOf(err, 'The next models could not be read. Try again.');
		} finally {
			if (this.readingOf === of) this.readingOf = null;
		}
	}

	async setTag(model: AccountModel, value: string, held: boolean): Promise<boolean> {
		const t = tagOf(value);
		this.problem = '';
		if (!isModelTag(t)) {
			this.problem = TAG_RULE;
			return false;
		}
		if (held && !model.tags.includes(t) && model.tags.length >= MODEL_TAGS_MOST) {
			this.problem = `A model holds at most ${MODEL_TAGS_MOST} tags: take one off first.`;
			return false;
		}
		this.working = model.model;
		try {
			await postOwn(this.path(), { action: held ? 'tag-model' : 'untag-model', model: model.model, tag: t });
			this.tagged(withTag(model, t, held), t, held);
			return true;
		} catch (err) {
			this.problem = failureOf(err, 'The tag was not saved. Try again.');
			return false;
		} finally {
			this.working = null;
		}
	}

	private tagged(model: AccountModel, t: string, held: boolean): void {
		if (!this.listing) return;
		const listing = !held && this.tag === t ? { ...this.listing, rows: this.listing.rows.filter((m) => m.model !== model.model) } : withRow(this.listing, model);
		this.listing = listing;
		if (held) this.known = [...new Set([...this.known, t])].sort();
		else if (listing.next === null && !listing.rows.some((m) => m.tags.includes(t)) && (this.tag === null || this.tag === t)) this.known = this.known.filter((k) => k !== t);
	}
}

export class ModelResultsReader {
	results = $state<ModelResults | null>(null);
	failed = $state(false);
	private shownFor: string | null = null;
	private asked = 0;

	constructor(private readonly path: () => string) {}

	async read(prefix: string): Promise<void> {
		const n = ++this.asked;
		if (prefix !== this.shownFor) {
			this.shownFor = null;
			this.results = null;
			this.failed = false;
		}
		try {
			const results = await fetchOwn<ModelResults>(`${this.path()}?model=${encodeURIComponent(prefix)}`);
			if (n !== this.asked) return;
			this.results = results;
			this.failed = false;
			this.shownFor = prefix;
		} catch {
			if (n === this.asked && this.shownFor !== prefix) this.failed = true;
		}
	}
}
