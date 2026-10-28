import { afterEach, describe, expect, it, vi } from 'vitest';
import { columnsFit, fitTable } from './fitTable';

describe('whether a table fits its space', () => {
	it('fits while its columns need no more than its container has, a pixel of rounding included', () => {
		expect(columnsFit(900, 880)).toBe(true);
		expect(columnsFit(900, 901)).toBe(true);
		expect(columnsFit(900, 1091)).toBe(false);
	});
});

class FakeObserver {
	static last: FakeObserver | null = null;
	observed: unknown[] = [];
	disconnected = false;
	constructor(readonly callback: () => void) {
		FakeObserver.last = this;
	}
	observe(target: unknown) {
		this.observed.push(target);
	}
	disconnect() {
		this.disconnected = true;
	}
}

class FakeMutations {
	static last: FakeMutations | null = null;
	watched: [unknown, MutationObserverInit][] = [];
	disconnected = false;
	constructor(readonly callback: () => void) {
		FakeMutations.last = this;
	}
	observe(target: unknown, options: MutationObserverInit) {
		this.watched.push([target, options]);
	}
	disconnect() {
		this.disconnected = true;
	}
}

function fakeTable(columnsWidth: () => number) {
	const classes = new Set<string>();
	const table = {
		classList: {
			remove: (c: string) => classes.delete(c),
			toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)),
			contains: (c: string) => classes.has(c)
		}
	};
	const wrapper = {
		clientWidth: 900,
		get scrollWidth() {
			return classes.has('stacked') ? this.clientWidth : Math.max(this.clientWidth, columnsWidth());
		},
		querySelector: () => table
	};
	return { table, wrapper, stacked: () => classes.has('stacked') };
}

describe('fitTable', () => {
	const frames: (() => void)[] = [];
	const cancelled: number[] = [];

	function setUp() {
		vi.stubGlobal('ResizeObserver', FakeObserver);
		vi.stubGlobal('MutationObserver', FakeMutations);
		vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
		vi.stubGlobal('cancelAnimationFrame', (id: number) => cancelled.push(id));
	}

	const nextFrame = () => frames.splice(0).forEach((run) => run());

	afterEach(() => {
		vi.unstubAllGlobals();
		frames.length = 0;
		cancelled.length = 0;
	});

	it('stacks a table on mount when its columns do not fit, and watches both the container and the table', () => {
		setUp();
		const t = fakeTable(() => 1091);
		fitTable(t.wrapper as unknown as HTMLElement);
		expect(t.stacked()).toBe(true);
		expect(FakeObserver.last?.observed).toEqual([t.wrapper, t.table]);
	});

	it('measures the columns afresh on every change, so a table that needs less than when it stacked becomes a table again', () => {
		setUp();
		let needed = 1091;
		const t = fakeTable(() => needed);
		fitTable(t.wrapper as unknown as HTMLElement);
		expect(t.stacked()).toBe(true);
		needed = 820;
		FakeObserver.last?.callback();
		FakeObserver.last?.callback();
		expect(frames).toHaveLength(1);
		nextFrame();
		expect(t.stacked()).toBe(false);
		t.wrapper.clientWidth = 700;
		FakeObserver.last?.callback();
		nextFrame();
		expect(t.stacked()).toBe(true);
	});

	it('measures again when a cell changes in place, since a stacked table keeps its size while the columns it needs shrink', () => {
		setUp();
		let needed = 1091;
		const t = fakeTable(() => needed);
		fitTable(t.wrapper as unknown as HTMLElement);
		expect(FakeMutations.last?.watched).toEqual([[t.table, { childList: true, subtree: true, characterData: true }]]);
		needed = 820;
		FakeMutations.last?.callback();
		nextFrame();
		expect(t.stacked()).toBe(false);
	});

	it('stops watching and drops a pending measure when the table goes', () => {
		setUp();
		const t = fakeTable(() => 800);
		const cleanup = fitTable(t.wrapper as unknown as HTMLElement);
		FakeObserver.last?.callback();
		if (typeof cleanup === 'function') cleanup();
		expect(FakeObserver.last?.disconnected).toBe(true);
		expect(FakeMutations.last?.disconnected).toBe(true);
		expect(cancelled).toEqual([1]);
	});
});
