import { page } from '$app/state';
import { fetchOwn, OwnFetchError } from './fetchOwn';
import { recheckSession, whenSessionResolved } from './state/session.svelte';

export class OwnResource<T> {
	data = $state<T | null>(null);
	loading = $state(true);
	anonymous = $state(false);
	error = $state('');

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
	}

	async refresh(path: string = page.url.pathname): Promise<void> {
		if (this.anonymous || this.loading) return;
		try {
			this.data = await fetchOwn<T>(path);
		} catch {
			return;
		}
	}
}
