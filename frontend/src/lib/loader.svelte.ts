import { untrack } from 'svelte';
import { page } from '$app/state';
import { fetchOwn, OwnFetchError } from './fetchOwn';
import { handlePromiseError } from './handlePromiseError';
import { factsOf, movesOf, startsAndEnds } from './liveFold';
import { newRunEdges, Reread } from './reread';
import { live } from './state/live.svelte';
import { recheckSession, whenSessionResolved } from './state/session.svelte';
import { recheckWorkspaces } from './state/workspaces.svelte';

export class OwnResource<T> {
	data = $state<T | null>(null);
	loading = $state(true);
	anonymous = $state(false);
	error = $state('');
	readAt = $state(0);
	askedTold = $state(0);
	private path = '';
	private pending = false;
	private seenOpen: number | null = null;
	private openedDuringLoad = false;
	private generation = 0;
	private readonly reread = new Reread<{ of: number; told: number; data: T }>(
		async () => {
			const told = live.told;
			return { of: this.generation, told, data: await fetchOwn<T>(this.path) };
		},
		({ of, told, data }) => {
			if (of !== this.generation) return;
			this.data = data;
			this.readAt = live.seq;
			this.askedTold = told;
			this.error = '';
		},
		(err) => {
			if (err instanceof OwnFetchError && err.status === 403) recheckWorkspaces();
			else if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			else handlePromiseError(err, 'Could not refresh this page.');
		}
	);

	constructor() {
		$effect(() => {
			const opened = live.opened;
			untrack(() => this.reopened(opened));
		});
	}

	rereadOnRunEdges(): void {
		let seen = untrack(() => startsAndEnds(live.facts));
		$effect(() => {
			const n = newRunEdges(seen, startsAndEnds(live.facts));
			if (n !== null) {
				seen = n;
				untrack(() => void this.refresh());
			}
		});
	}

	rereadOnFacts(types: ReadonlySet<string>): void {
		let seen = untrack(() => factsOf(live.facts, types));
		$effect(() => {
			const n = newRunEdges(seen, factsOf(live.facts, types));
			if (n !== null) {
				seen = n;
				untrack(() => void this.refresh());
			}
		});
	}

	rereadOnOrderMoves(order: () => string | null): void {
		let seen = untrack(() => movesOf(live.facts, order()));
		$effect(() => {
			const next = newRunEdges(seen, movesOf(live.facts, order()));
			if (next !== null) {
				seen = next;
				untrack(() => void this.refresh());
			}
		});
	}

	rereadOnMenusWhile(waiting: () => boolean): void {
		let seen = untrack(() => live.menu);
		$effect(() => {
			const menu = live.menu;
			if (menu === null || menu === seen) return;
			seen = menu;
			if (untrack(waiting)) untrack(() => void this.refresh());
		});
	}

	rereadOnAccountChanges(): void {
		this.rereadOnEachChange(() => live.account);
	}

	rereadOnWorkspaceChanges(): void {
		this.rereadOnEachChange(() => live.workspaceChanged);
	}

	rereadOnNodeChanges(): void {
		this.rereadOnEachChange(() => live.nodeChanged);
	}

	rereadOnOrderChanges(order: () => string | null): void {
		this.rereadOnEachChange(() => {
			const mine = order();
			return mine === null ? null : (live.orderChanged[mine] ?? null);
		});
	}

	private rereadOnEachChange(last: () => string | null): void {
		let seen = untrack(last);
		$effect(() => {
			const told = last();
			if (told === null || told === seen) return;
			seen = told;
			untrack(() => void this.refresh());
		});
	}

	private reopened(opened: number): void {
		if (this.seenOpen === null || opened <= this.seenOpen) return;
		this.seenOpen = opened;
		if (this.loading) this.openedDuringLoad = true;
		void this.refresh();
	}

	async load(path: string = page.url.pathname, onLoaded?: (data: T) => void): Promise<void> {
		this.path = path;
		this.generation += 1;
		this.seenOpen = live.opened;
		this.loading = true;
		this.error = '';
		const state = await whenSessionResolved();
		if (state === 'anonymous') {
			this.anonymous = true;
			this.loading = false;
			return;
		}
		try {
			const told = live.told;
			const data = await fetchOwn<T>(path);
			onLoaded?.(data);
			this.data = data;
			this.readAt = live.seq;
			this.askedTold = told;
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			this.error =
				err instanceof OwnFetchError && err.status === 404
					? 'Not found.'
					: err instanceof Error
						? err.message
						: 'Could not load this page.';
		} finally {
			this.loading = false;
		}
		const again = this.pending;
		this.pending = false;
		const reopened = this.openedDuringLoad;
		this.openedDuringLoad = false;
		if (this.error) {
			if (reopened) await this.load(path, onLoaded);
			return;
		}
		if (again) void this.refresh();
	}

	async refresh(): Promise<void> {
		if (this.anonymous) return;
		if (this.loading) {
			this.pending = true;
			return;
		}
		await this.reread.request();
	}

	dispose(): void {
		this.pending = false;
		this.openedDuringLoad = false;
		this.reread.stop();
	}
}
