import { describe, expect, it, vi } from 'vitest';
import { OwnFetchError } from './fetchOwn';

const calls = vi.hoisted(() => ({ fetchOwn: [] as string[], recheck: 0, toasted: [] as string[] }));
const answers = vi.hoisted(() => ({ next: (): Promise<unknown> => Promise.resolve({}) }));

vi.mock('$app/state', () => ({ page: { url: { pathname: '/accounts/me/bill' } } }));
vi.mock('./fetchOwn', async (orig) => ({
	...(await orig<typeof import('./fetchOwn')>()),
	fetchOwn: (path: string) => {
		calls.fetchOwn.push(path);
		return answers.next();
	}
}));
vi.mock('./handlePromiseError', () => ({
	handlePromiseError: (err: unknown, context: string) => {
		calls.toasted.push(`${context} ${(err as Error).message}`);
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
		expect(calls.toasted).toEqual([]);
	});

	it('reports any other failed refresh and keeps the data it had', async () => {
		const res = new OwnResource<{ n: number }>();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		answers.next = () => Promise.reject(new OwnFetchError(502, 'The Windlet API did not answer. Try again in a moment.'));
		await res.refresh();
		expect(res.data).toEqual({ n: 1 });
		expect(res.error).toBe('');
		expect(calls.toasted).toEqual(['Could not refresh this page. The Windlet API did not answer. Try again in a moment.']);
	});

	it('reads the path it was loaded for, not the page the browser moved to', async () => {
		const res = new OwnResource<{ n: number }>();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load('/accounts/me');
		calls.fetchOwn.length = 0;
		await res.refresh();
		expect(calls.fetchOwn).toEqual(['/accounts/me']);
	});

	it('drops a refresh asked for during a load that failed, and clears the error when a later refresh succeeds', async () => {
		const res = new OwnResource<{ n: number }>();
		let fail!: (e: unknown) => void;
		answers.next = () => new Promise((_, rej) => (fail = rej));
		const loading = res.load();
		await Promise.resolve();
		await Promise.resolve();
		void res.refresh();
		calls.fetchOwn.length = 0;
		fail(new OwnFetchError(502, 'down'));
		await loading;
		await Promise.resolve();
		expect(res.error).toBe('down');
		expect(calls.fetchOwn).toEqual([]);
		answers.next = () => Promise.resolve({ n: 3 });
		await res.refresh();
		expect(res.data).toEqual({ n: 3 });
		expect(res.error).toBe('');
	});

	it('reads no more once disposed', async () => {
		const res = new OwnResource<{ n: number }>();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		res.dispose();
		calls.fetchOwn.length = 0;
		await res.refresh();
		expect(calls.fetchOwn).toEqual([]);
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
