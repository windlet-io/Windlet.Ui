import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OwnFetchError } from './fetchOwn';

const calls = vi.hoisted(() => ({ fetchOwn: [] as string[], recheck: 0, workspaces: 0, toasted: [] as string[] }));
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
vi.mock('./state/workspaces.svelte', () => ({
	recheckWorkspaces: () => {
		calls.workspaces += 1;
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
const { live } = await import('./state/live.svelte');

const roots: (() => void)[] = [];

function own(): InstanceType<typeof OwnResource<{ n: number }>> {
	let res!: InstanceType<typeof OwnResource<{ n: number }>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<{ n: number }>();
		})
	);
	flushSync();
	return res;
}

function ownFollowingRuns(): InstanceType<typeof OwnResource<{ n: number }>> {
	let res!: InstanceType<typeof OwnResource<{ n: number }>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<{ n: number }>();
			res.rereadOnRunEdges();
		})
	);
	flushSync();
	return res;
}

function ownFollowingFacts(types: ReadonlySet<string>): InstanceType<typeof OwnResource<{ n: number }>> {
	let res!: InstanceType<typeof OwnResource<{ n: number }>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<{ n: number }>();
			res.rereadOnFacts(types);
		})
	);
	flushSync();
	return res;
}

const following = { order: 'o-1' };

function ownFollowingTheMoves(): InstanceType<typeof OwnResource<{ n: number }>> {
	let res!: InstanceType<typeof OwnResource<{ n: number }>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<{ n: number }>();
			res.rereadOnOrderMoves(() => following.order);
		})
	);
	flushSync();
	return res;
}

const switching = $state({ order: 'o-1' as string | null });

function ownFollowingASwitchingOrder(): InstanceType<typeof OwnResource<{ n: number }>> {
	let res!: InstanceType<typeof OwnResource<{ n: number }>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<{ n: number }>();
			res.rereadOnOrderMoves(() => switching.order);
		})
	);
	flushSync();
	return res;
}

const several = $state({ orders: ['s-1', 's-2'] as string[] });

function ownFollowingSeveralOrders(): InstanceType<typeof OwnResource<{ n: number }>> {
	let res!: InstanceType<typeof OwnResource<{ n: number }>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<{ n: number }>();
			res.rereadOnOrdersMoves(() => several.orders);
		})
	);
	flushSync();
	return res;
}

function ownFollowingTheAccount(): InstanceType<typeof OwnResource<{ n: number }>> {
	let res!: InstanceType<typeof OwnResource<{ n: number }>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<{ n: number }>();
			res.rereadOnAccountChanges();
		})
	);
	flushSync();
	return res;
}

function ownFollowingTheOrder(order: string): InstanceType<typeof OwnResource<{ n: number }>> {
	let res!: InstanceType<typeof OwnResource<{ n: number }>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<{ n: number }>();
			res.rereadOnOrderChanges(() => order);
		})
	);
	flushSync();
	return res;
}

function ownFollowingTheNodes(): InstanceType<typeof OwnResource<{ n: number }>> {
	let res!: InstanceType<typeof OwnResource<{ n: number }>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<{ n: number }>();
			res.rereadOnNodeChanges();
		})
	);
	flushSync();
	return res;
}

const waiting = { now: true };

function ownFollowingMenus(): InstanceType<typeof OwnResource<{ n: number }>> {
	let res!: InstanceType<typeof OwnResource<{ n: number }>>;
	roots.push(
		$effect.root(() => {
			res = new OwnResource<{ n: number }>();
			res.rereadOnMenusWhile(() => waiting.now);
		})
	);
	flushSync();
	return res;
}

const menu = (n: number) => ({ cloud: 'windlet', currency: 'EUR', sizes: [], n }) as unknown as NonNullable<typeof live.menu>;

function told(type: string): void {
	live.facts = [...live.facts, { type, time: '2026-10-23T10:00:00Z', data: {} }];
	flushSync();
}

function toldOf(type: string, correlationid: string): void {
	live.facts = [...live.facts, { type, time: '2026-10-23T10:00:00Z', data: {}, correlationid }];
	flushSync();
}

function open(): void {
	live.opened += 1;
	flushSync();
}

beforeEach(() => {
	calls.fetchOwn.length = 0;
	calls.recheck = 0;
	calls.workspaces = 0;
	calls.toasted.length = 0;
});

afterEach(() => {
	for (const stop of roots.splice(0)) stop();
	live.opened = 0;
	live.seq = 0;
	live.told = 0;
	live.facts = [];
	live.account = null;
	live.nodeChanged = null;
	live.orderChanged = {};
	live.menu = null;
	waiting.now = true;
});

describe('OwnResource', () => {
	it('keeps the answer of the last load when an earlier one lands after it, and stays loading until it has', async () => {
		const res = own();
		let first!: (v: { n: number }) => void;
		let second!: (v: { n: number }) => void;
		answers.next = () => new Promise((r) => (first = r));
		const a = res.load('/a');
		await vi.waitFor(() => expect(calls.fetchOwn).toEqual(['/a']));
		answers.next = () => new Promise((r) => (second = r));
		const b = res.load('/b');
		await vi.waitFor(() => expect(calls.fetchOwn).toEqual(['/a', '/b']));
		second({ n: 2 });
		await b;
		first({ n: 1 });
		await a;
		expect(res.data).toEqual({ n: 2 });
		expect(res.loading).toBe(false);
	});

	it('stays loading while a later load is on its way, though an earlier one has landed', async () => {
		const res = own();
		let first!: (v: { n: number }) => void;
		answers.next = () => new Promise((r) => (first = r));
		const a = res.load('/a');
		await vi.waitFor(() => expect(calls.fetchOwn).toEqual(['/a']));
		answers.next = () => new Promise(() => {});
		void res.load('/b');
		await vi.waitFor(() => expect(calls.fetchOwn).toEqual(['/a', '/b']));
		first({ n: 1 });
		await a;
		expect(res.data).toBeNull();
		expect(res.loading).toBe(true);
	});

	it('works a path given as a function out again at each read, so a reread on a run edge asks for the window as it stands then', async () => {
		const res = ownFollowingRuns();
		let at = 1;
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load(() => `/usage?from=${at}`);
		at = 2;
		told('JobStarted');
		await vi.waitFor(() => expect(calls.fetchOwn).toEqual(['/usage?from=1', '/usage?from=2']));
	});

	it('follows another order from its first move, however many moves the one before it made', async () => {
		switching.order = 'o-1';
		const res = ownFollowingASwitchingOrder();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		for (const move of ['JobQueued', 'JobPlaced', 'ImagePulled', 'JobListening', 'JobStopped']) toldOf(move, 'o-1');
		await vi.waitFor(() => expect(calls.fetchOwn.length).toBeGreaterThan(1));
		await Promise.resolve();
		const before = calls.fetchOwn.length;
		switching.order = 'o-9';
		flushSync();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(before);
		answers.next = () => Promise.resolve({ n: 9 });
		toldOf('JobQueued', 'o-9');
		await vi.waitFor(() => expect(res.data).toEqual({ n: 9 }));
		expect(calls.fetchOwn).toHaveLength(before + 1);
	});

	it('reads again on a move of any of the orders it follows, and of one it follows later from its first move (Windlet.Ui#253)', async () => {
		several.orders = ['s-1', 's-2'];
		const res = ownFollowingSeveralOrders();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		toldOf('JobPlaced', 's-3');
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		toldOf('JobFinished', 's-1');
		await vi.waitFor(() => expect(calls.fetchOwn).toHaveLength(2));
		toldOf('JobFinished', 's-2');
		await vi.waitFor(() => expect(calls.fetchOwn).toHaveLength(3));
		several.orders = ['s-2', 's-3'];
		flushSync();
		await vi.waitFor(() => expect(calls.fetchOwn).toHaveLength(4));
	});

	it("reads again on each move of the order it follows, never on its pull's progress nor another order's facts", async () => {
		const res = ownFollowingTheMoves();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		toldOf('ImagePulling', 'o-1');
		toldOf('JobPlaced', 'o-2');
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		answers.next = () => Promise.resolve({ n: 2 });
		toldOf('JobPlaced', 'o-1');
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		answers.next = () => Promise.resolve({ n: 3 });
		toldOf('JobListening', 'o-1');
		await vi.waitFor(() => expect(res.data).toEqual({ n: 3 }));
		expect(calls.fetchOwn).toHaveLength(3);
	});

	it('reads again on each fact of the types it follows, and on no other', async () => {
		const res = ownFollowingFacts(new Set(['JobQueued', 'JobPlaced']));
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		told('ImagePulling');
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		answers.next = () => Promise.resolve({ n: 2 });
		told('JobQueued');
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		answers.next = () => Promise.resolve({ n: 3 });
		told('JobPlaced');
		await vi.waitFor(() => expect(res.data).toEqual({ n: 3 }));
		expect(calls.fetchOwn).toHaveLength(3);
	});

	it('loads the page path and rechecks the session when a refresh is refused with 401', async () => {
		const res = own();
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

	it('says nothing when a refresh is refused because the person is no longer in the workspace', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		answers.next = () => Promise.reject(new OwnFetchError(403, 'Not found.'));
		await res.refresh();
		expect(res.data).toEqual({ n: 1 });
		expect(calls.recheck).toBe(0);
		expect(calls.workspaces).toBe(1);
		expect(calls.toasted).toEqual([]);
	});

	it('reports any other failed refresh and keeps the data it had', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		answers.next = () => Promise.reject(new OwnFetchError(502, 'The Windlet API did not answer. Try again in a moment.'));
		await res.refresh();
		expect(res.data).toEqual({ n: 1 });
		expect(res.error).toBe('');
		expect(calls.toasted).toEqual(['Could not refresh this page. The Windlet API did not answer. Try again in a moment.']);
	});

	it('reads the path it was loaded for, not the page the browser moved to', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load('/accounts/me');
		calls.fetchOwn.length = 0;
		await res.refresh();
		expect(calls.fetchOwn).toEqual(['/accounts/me']);
	});

	it('drops a refresh asked for during a load that failed, and clears the error when a later refresh succeeds', async () => {
		const res = own();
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
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		res.dispose();
		calls.fetchOwn.length = 0;
		await res.refresh();
		expect(calls.fetchOwn).toEqual([]);
	});

	it('runs a refresh asked for during a load once the load is done', async () => {
		const res = own();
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

	it('re-reads once each time the event stream opens after its load', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		answers.next = () => Promise.resolve({ n: 2 });
		open();
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		answers.next = () => Promise.resolve({ n: 3 });
		open();
		await vi.waitFor(() => expect(res.data).toEqual({ n: 3 }));
		expect(calls.fetchOwn).toEqual(['/accounts/me/bill', '/accounts/me/bill', '/accounts/me/bill']);
	});

	it('does not re-read for an open that came before its load', async () => {
		const res = own();
		open();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		flushSync();
		await Promise.resolve();
		expect(calls.fetchOwn).toEqual(['/accounts/me/bill']);
	});

	it('re-reads once more when the stream opened while the load was in flight', async () => {
		const res = own();
		let release!: (v: { n: number }) => void;
		answers.next = () => new Promise((r) => (release = r));
		const loading = res.load();
		await Promise.resolve();
		await Promise.resolve();
		open();
		answers.next = () => Promise.resolve({ n: 2 });
		release({ n: 1 });
		await loading;
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		expect(calls.fetchOwn).toEqual(['/accounts/me/bill', '/accounts/me/bill']);
	});

	it('loads again when the stream opened while a load was failing, so the page shows the reading taken after the open', async () => {
		const res = own();
		let fail!: (e: unknown) => void;
		answers.next = () => new Promise((_, rej) => (fail = rej));
		const loading = res.load();
		await Promise.resolve();
		await Promise.resolve();
		open();
		answers.next = () => Promise.resolve({ n: 2 });
		fail(new OwnFetchError(502, 'down'));
		await loading;
		expect(res.data).toEqual({ n: 2 });
		expect(res.error).toBe('');
		expect(calls.fetchOwn).toEqual(['/accounts/me/bill', '/accounts/me/bill']);
		expect(calls.toasted).toEqual([]);
	});

	it('records how many node readings were told when each read was asked for, never when it landed, on a load and on a re-read (Windlet.Ui#160)', async () => {
		const res = own();
		live.told = 4;
		let release!: (v: { n: number }) => void;
		answers.next = () => new Promise((r) => (release = r));
		const loading = res.load();
		await vi.waitFor(() => expect(calls.fetchOwn).toHaveLength(1));
		live.told = 5;
		release({ n: 1 });
		await loading;
		expect(res.askedTold).toBe(4);
		answers.next = () => new Promise((r) => (release = r));
		const rereading = res.refresh();
		await vi.waitFor(() => expect(calls.fetchOwn).toHaveLength(2));
		live.told = 6;
		release({ n: 2 });
		await rereading;
		expect(res.data).toEqual({ n: 2 });
		expect(res.askedTold).toBe(5);
	});

	it('drops a re-read that lands while a later load is in flight, since the load brings the newer reading', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		let release!: (v: { n: number }) => void;
		answers.next = () => new Promise((r) => (release = r));
		const rereading = res.refresh();
		await Promise.resolve();
		answers.next = () => Promise.resolve({ n: 3 });
		live.seq = 7;
		await res.load();
		expect(res.data).toEqual({ n: 3 });
		expect(res.readAt).toBe(7);
		live.seq = 9;
		release({ n: 2 });
		await rereading;
		expect(res.data).toEqual({ n: 3 });
		expect(res.readAt).toBe(7);
	});

	it('re-reads when a job starts or ends once asked to follow runs, so an end told while a reading was in flight reaches the page', async () => {
		told('JobStarted');
		const res = ownFollowingRuns();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		told('ImagePulling');
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		answers.next = () => Promise.resolve({ n: 2 });
		told('JobStarted');
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		let release!: (v: { n: number }) => void;
		answers.next = () => new Promise((r) => (release = r));
		const rereading = res.refresh();
		await Promise.resolve();
		told('JobFinished');
		answers.next = () => Promise.resolve({ n: 4 });
		release({ n: 3 });
		await rereading;
		await vi.waitFor(() => expect(res.data).toEqual({ n: 4 }));
		expect(calls.fetchOwn).toHaveLength(4);
	});

	it('re-reads once for each change to the account told after it began following, and not for one told before (Windlet.Ui#136)', async () => {
		live.account = 'e-1';
		const res = ownFollowingTheAccount();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		answers.next = () => Promise.resolve({ n: 2 });
		live.account = 'e-2';
		flushSync();
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		live.account = null;
		flushSync();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(2);
	});

	it('re-reads once for each change to a node told after it began following, and not for a change to the account (Windlet.Ui#136)', async () => {
		live.nodeChanged = 'n-1';
		const res = ownFollowingTheNodes();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		live.account = 'e-1';
		flushSync();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		answers.next = () => Promise.resolve({ n: 2 });
		live.nodeChanged = 'n-2';
		flushSync();
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		expect(calls.fetchOwn).toHaveLength(2);
	});

	it('re-reads once for each change told of its own order, and not for another order, though both are told at once (Windlet.Ui#136)', async () => {
		live.orderChanged = { 'o-1': 'c-1' };
		const res = ownFollowingTheOrder('o-1');
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		live.orderChanged = { 'o-1': 'c-1', 'o-2': 'c-2' };
		flushSync();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		answers.next = () => Promise.resolve({ n: 2 });
		live.orderChanged = { 'o-1': 'c-3', 'o-2': 'c-4' };
		flushSync();
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		expect(calls.fetchOwn).toHaveLength(2);
	});

	it('re-reads on each menu the stream tells while it waits, never on the menu being let go nor while nothing waits (Windlet.Ui#153)', async () => {
		live.menu = menu(0);
		const res = ownFollowingMenus();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(1);
		answers.next = () => Promise.resolve({ n: 2 });
		live.menu = menu(1);
		flushSync();
		await vi.waitFor(() => expect(res.data).toEqual({ n: 2 }));
		live.menu = null;
		flushSync();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(2);
		waiting.now = false;
		live.menu = menu(2);
		flushSync();
		await Promise.resolve();
		expect(calls.fetchOwn).toHaveLength(2);
		waiting.now = true;
		answers.next = () => Promise.resolve({ n: 3 });
		live.menu = menu(3);
		flushSync();
		await vi.waitFor(() => expect(res.data).toEqual({ n: 3 }));
		expect(calls.fetchOwn).toHaveLength(3);
	});

	it('does not re-read on an open once disposed', async () => {
		const res = own();
		answers.next = () => Promise.resolve({ n: 1 });
		await res.load();
		res.dispose();
		open();
		await Promise.resolve();
		expect(calls.fetchOwn).toEqual(['/accounts/me/bill']);
	});

	it('notes the sequence of the facts received when each reading lands, and keeps it when a re-read fails', async () => {
		const res = own();
		expect(res.readAt).toBe(0);
		let release!: (v: { n: number }) => void;
		answers.next = () => new Promise((r) => (release = r));
		live.seq = 5;
		const loading = res.load();
		await Promise.resolve();
		await Promise.resolve();
		live.seq = 7;
		release({ n: 1 });
		await loading;
		expect(res.readAt).toBe(7);
		live.seq = 9;
		answers.next = () => Promise.resolve({ n: 2 });
		await res.refresh();
		expect(res.readAt).toBe(9);
		live.seq = 12;
		answers.next = () => Promise.reject(new OwnFetchError(502, 'down'));
		await res.refresh();
		expect(res.data).toEqual({ n: 2 });
		expect(res.readAt).toBe(9);
	});
});
