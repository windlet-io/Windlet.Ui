import { page } from '$app/state';
import { fetchOwn, OwnFetchError } from './fetchOwn';
import { handlePromiseError } from './handlePromiseError';
import { Reread } from './reread';
import { recheckSession, whenSessionResolved } from './state/session.svelte';

export class OwnResource<T> {
	data = $state<T | null>(null);
	loading = $state(true);
	anonymous = $state(false);
	error = $state('');
	private path = '';
	private pending = false;
	private readonly reread = new Reread<T>(
		() => fetchOwn<T>(this.path),
		(data) => {
			this.data = data;
			this.error = '';
		},
		(err) => {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			else handlePromiseError(err, 'Could not refresh this page.');
		}
	);

	async load(path: string = page.url.pathname, onLoaded?: (data: T) => void): Promise<void> {
		this.path = path;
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
		const again = this.pending;
		this.pending = false;
		if (again && !this.error) void this.refresh();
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
		this.reread.stop();
	}
}
