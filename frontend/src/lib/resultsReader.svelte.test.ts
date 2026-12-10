import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrderResults } from './apiTypes';

const calls = vi.hoisted(() => ({ fetched: [] as string[], answers: [] as (() => Promise<unknown>)[] }));

vi.mock('./fetchOwn', () => ({
	fetchOwn: (path: string) => {
		calls.fetched.push(path);
		const next = calls.answers.shift();
		return next ? next() : Promise.reject(new Error('no answer queued'));
	}
}));

const { ResultsReader } = await import('./resultsReader.svelte');

const A = '/accounts/me/orders/a/results';
const B = '/accounts/me/orders/b/results';

function deferred<T>() {
	let resolve!: (value: T) => void, reject!: (err: unknown) => void;
	const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
	return { promise, resolve, reject };
}

const results = (markdown: string | null): OrderResults => ({ order: 'o', source: markdown ? 'run' : null, markdown, set_at: null, unread: null });

beforeEach(() => {
	calls.fetched.length = 0;
	calls.answers.length = 0;
});

describe('a results read (Windlet.Ui#271, #276)', () => {
	it('keeps what it shows while it reads them again, and through a read again that fails', async () => {
		const reader = new ResultsReader<OrderResults>();
		calls.answers.push(() => Promise.resolve(results('# One')));
		expect(await reader.read(A)).toBe(true);
		const again = deferred<OrderResults>();
		calls.answers.push(() => again.promise);
		const reading = reader.read(A);
		expect(reader.results?.markdown).toBe('# One');
		again.reject(new Error('down'));
		expect(await reading).toBe(false);
		expect(reader.results?.markdown).toBe('# One');
		expect(reader.failed).toBe(false);
		expect(calls.fetched).toEqual([A, A]);
	});

	it('says a first read failed, and shows nothing of another while it reads this one', async () => {
		const reader = new ResultsReader<OrderResults>();
		calls.answers.push(() => Promise.reject(new Error('down')));
		await reader.read(A);
		expect(reader.failed).toBe(true);
		calls.answers.push(() => Promise.resolve(results('# A')));
		await reader.read(A);
		const other = deferred<OrderResults>();
		calls.answers.push(() => other.promise);
		const reading = reader.read(B);
		expect(reader.results).toBeNull();
		other.resolve(results(null));
		await reading;
		expect(reader.results?.markdown).toBeNull();
	});

	it("never shows one order's results on another's page, whatever order the answers land in", async () => {
		const reader = new ResultsReader<OrderResults>();
		const slowA = deferred<OrderResults>();
		calls.answers.push(() => slowA.promise, () => Promise.resolve(results('# B')));
		const a = reader.read(A);
		await reader.read(B);
		slowA.resolve(results('# A'));
		await a;
		expect(reader.results?.markdown).toBe('# B');
	});

	it('applies only the last read started of one order, so a read back after a change and a read again cannot swap', async () => {
		const reader = new ResultsReader<OrderResults>();
		const first = deferred<OrderResults>(), second = deferred<OrderResults>();
		calls.answers.push(() => first.promise, () => second.promise);
		const a = reader.read(A);
		const b = reader.read(A);
		second.resolve(results('# New'));
		await b;
		first.resolve(results('# Old'));
		expect(await a).toBe(true);
		expect(reader.results?.markdown).toBe('# New');
	});

	it('answers a read overtaken by another with how the last one ended, so a change is not said unread while its results show', async () => {
		const reader = new ResultsReader<OrderResults>();
		const first = deferred<OrderResults>(), second = deferred<OrderResults>();
		calls.answers.push(() => first.promise, () => second.promise);
		const a = reader.read(A);
		const b = reader.read(A);
		first.reject(new Error('down'));
		second.resolve(results('# New'));
		expect(await a).toBe(true);
		expect(await b).toBe(true);

		const third = deferred<OrderResults>(), fourth = deferred<OrderResults>();
		calls.answers.push(() => third.promise, () => fourth.promise);
		const c = reader.read(B);
		const d = reader.read(B);
		third.resolve(results('# Old'));
		fourth.reject(new Error('down'));
		expect(await c).toBe(false);
		expect(await d).toBe(false);
	});
});
