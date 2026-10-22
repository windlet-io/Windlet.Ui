import { page } from '$app/state';
import { fetchOwn, OwnFetchError } from './fetchOwn';
import { Reread } from './reread';
import { recheckSession, whenSessionResolved } from './state/session.svelte';

export class OwnResource<T> {
	data = $state<T | null>(null);
	loading = $state(true);
	anonymous = $state(false);
	error = $state('');
	private pending = false;
	private readonly reread = new Reread<T>(
		() => fetchOwn<T>(page.url.pathname),
		(data) => {
			this.data = data;
		},
		(err) => {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
		}
	);

	async load(path: string = page.url.pathname, onLoaded?: (data: T) => void): Promise<void> {
		this.loading = true;
		this.error = '';
		const state = await whenSessionResolved();
		if (state === 'anonymous') {
			this.anonymous = true;
			this.loading = false;
			return;
		}
		try {
			const data = await fetchOwn<T>(path);
			onLoaded?.(data);
			this.data = data;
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
		if (this.pending) {
			this.pending = false;
			void this.refresh();
		}
	}

	async refresh(): Promise<void> {
		if (this.anonymous) return;
		if (this.loading) {
			this.pending = true;
			return;
		}
		await this.reread.request();
	}
}
