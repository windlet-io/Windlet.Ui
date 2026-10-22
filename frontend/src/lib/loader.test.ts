import { describe, expect, it, vi } from 'vitest';
import { OwnFetchError } from './fetchOwn';

const calls = vi.hoisted(() => ({ fetchOwn: [] as string[], recheck: 0 }));
const answers = vi.hoisted(() => ({ next: (): Promise<unknown> => Promise.resolve({}) }));

vi.mock('$app/state', () => ({ page: { url: { pathname: '/accounts/me/bill' } } }));
vi.mock('./fetchOwn', async (orig) => ({
	...(await orig<typeof import('./fetchOwn')>()),
	fetchOwn: (path: string) => {
		calls.fetchOwn.push(path);
		return answers.next();
	}
}));
vi.mock('./state/session.svelte', () => ({
	whenSessionResolved: () => Promise.resolve('authenticated'),
	recheckSession: () => {
		calls.recheck += 1;
		return Promise.resolve();
	}
}));

const { OwnResource } = await import('./loader.svelte');

describe('OwnResource', () => {
	it('loads the page path and rechecks the session when a refresh is refused with 401', async () => {
		const res = new OwnResource<{ n: number }>();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		expect(res.data).toEqual({ n: 1 });
		expect(calls.fetchOwn).toEqual(['/accounts/me/bill']);
		answers.next = () => Promise.reject(new OwnFetchError(401, 'Sign in to see this.'));
		await res.refresh();
		expect(res.data).toEqual({ n: 1 });
		expect(calls.recheck).toBe(1);
	});

	it('runs a refresh asked for during a load once the load is done', async () => {
		const res = new OwnResource<{ n: number }>();
		let release!: (v: { n: number }) => void;
		answers.next = () => new Promise((r) => (release = r));
		const loading = res.load();
		await Promise.resolve();
		await Promise.resolve();
		void res.refresh();
		answers.next = () => Promise.resolve({ n: 2 });
		release({ n: 1 });
		await loading;
		await Promise.resolve();
		await Promise.resolve();
		expect(res.data).toEqual({ n: 2 });
	});
});
