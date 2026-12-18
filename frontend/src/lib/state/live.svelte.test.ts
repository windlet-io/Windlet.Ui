import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectivity } from './connectivity.svelte';
import { connectLive, disconnectLive, hear, live, quotedNow } from './live.svelte';
import { recheckSession, session, setUser } from './session.svelte';
import { formatSseFrame } from '#lib/sse.js';

const menu = (own_models: unknown[], currency: unknown = 'EUR'): string =>
	`data: ${JSON.stringify({ specversion: '1.0', source: 'io.windlet.platform', type: 'Menu', time: '2026-10-29T10:00:00Z', data: { cloud: 'windlet', currency, own_models } })}

`;

const card = { model: 'NVIDIA GeForce RTX 5090', memory_bytes: 34190917632, compute: { api: 'cuda' }, disk_bytes: 53687091200, devices: 1, devices_free: 1 };

const queued = (id: string, order: string): string =>
	formatSseFrame({ id, type: 'JobQueued', time: '2026-10-23T10:00:00.000Z', data: { order, attempt: 1 } });

function stream(text: string): Response {
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new TextEncoder().encode(text));
			controller.close();
		}
	});
	return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

const signedIn = (isAuthenticated: boolean): Response =>
	new Response(JSON.stringify({ isAuthenticated, accountId: 'acc', userEmail: 'a@example.com' }), { headers: { 'Content-Type': 'application/json' } });

function refusedStream(answers: (() => Promise<Response>)[], authenticated: () => boolean) {
	const events = vi.fn((_url: string, _init: RequestInit) => answers[events.mock.calls.length - 1]!());
	const fetch = vi.fn((url: string, init: RequestInit) =>
		url === '/accounts/currentUser' ? Promise.resolve(signedIn(authenticated())) : events(url, init)
	);
	vi.stubGlobal('window', {});
	vi.stubGlobal('document', {});
	vi.stubGlobal('fetch', fetch);
	setUser({ accountId: 'acc', email: 'a@example.com', authenticated: true });
	return events;
}

afterEach(() => {
	disconnectLive();
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	setUser(null);
	session.expired = false;
});

describe('the live stream', () => {
	it("keeps the menu's charged across a lost stream, each Menu telling it anew, and lets it go on a disconnect (Windlet.Ui#188)", async () => {
		const told = (charged?: boolean) => ({ type: 'Menu', time: '2026-11-10T00:00:00Z', data: { cloud: 'windlet', currency: 'EUR', sizes: [], ...(charged === undefined ? {} : { charged }) } });
		hear(told(true));
		expect([live.charged, quotedNow()]).toEqual([true, true]);
		hear(told(false));
		expect([live.charged, quotedNow()]).toEqual([false, false]);
		hear(told());
		expect([live.charged, quotedNow()]).toEqual([null, false]);
		disconnectLive();

		vi.useFakeTimers();
		const frame = `data: ${JSON.stringify({ specversion: '1.0', source: 'io.windlet.platform', type: 'Menu', time: '2026-11-10T00:00:00Z', data: { cloud: 'windlet', currency: 'EUR', sizes: [], charged: true } })}\n\n`;
		const answers: (() => Promise<Response>)[] = [() => Promise.resolve(stream(`retry: 1\n\n${frame}`)), () => new Promise<Response>(() => {})];
		const fetch = vi.fn(() => answers[fetch.mock.calls.length - 1]!());
		vi.stubGlobal('window', {});
		vi.stubGlobal('fetch', fetch);
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(0);
		await vi.advanceTimersByTimeAsync(2);
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(live.menu).toBeNull();
		expect([live.charged, quotedNow()]).toEqual([true, true]);
		disconnectLive();
		expect([live.charged, quotedNow()]).toEqual([null, false]);
	});

	it('counts each open of the stream, not a failed or non-stream connection, reports the stream lost after those and after an ended stream, and keeps the count when disconnected', async () => {
		vi.useFakeTimers();
		const answers: (() => Promise<Response>)[] = [
			() => Promise.resolve(stream('retry: 1\n\n')),
			() => Promise.reject(new TypeError('network down')),
			() => Promise.resolve(new Response('busy', { status: 503 })),
			() => Promise.resolve(new Response('<html>a captive portal</html>', { status: 200, headers: { 'Content-Type': 'text/html' } })),
			() => Promise.resolve(stream('')),
			() => new Promise<Response>(() => {})
		];
		const fetch = vi.fn(() => answers[fetch.mock.calls.length - 1]!());
		vi.stubGlobal('window', {});
		vi.stubGlobal('fetch', fetch);
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const before = live.opened;
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(0);
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(live.opened).toBe(before + 1);
		await vi.advanceTimersByTimeAsync(1 + 2 + 4 + 8 + 1);
		expect(fetch).toHaveBeenCalledTimes(6);
		expect(live.opened).toBe(before + 2);
		expect(connectivity.stream).toBe(true);
		disconnectLive();
		expect(live.opened).toBe(before + 2);
	});

	it('numbers the facts it receives on and on, across a reconnect and a disconnect, while a disconnect empties them', async () => {
		vi.useFakeTimers();
		const answers: (() => Promise<Response>)[] = [
			() => Promise.resolve(stream(`retry: 1\n\n${queued('1', 'o-1')}${queued('2', 'o-2')}`)),
			() => Promise.resolve(stream(queued('3', 'o-3'))),
			() => new Promise<Response>(() => {}),
			() => Promise.resolve(stream(`retry: 1\n\n${queued('1', 'o-4')}`)),
			() => new Promise<Response>(() => {})
		];
		const fetch = vi.fn(() => answers[fetch.mock.calls.length - 1]!());
		vi.stubGlobal('window', {});
		vi.stubGlobal('fetch', fetch);
		const before = live.seq;
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(0);
		await vi.advanceTimersByTimeAsync(1 + 1);
		expect(fetch).toHaveBeenCalledTimes(3);
		expect(live.facts.map((f) => f.seq)).toEqual([before + 1, before + 2, before + 3]);
		expect(live.seq).toBe(before + 3);
		disconnectLive();
		expect(live.facts).toEqual([]);
		expect(live.seq).toBe(before + 3);
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(0);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(5);
		expect(live.facts.map((f) => [f.data.order, f.seq])).toEqual([['o-4', before + 4]]);
		expect(live.seq).toBe(before + 4);
	});

	it('hears the image being pulled, forgets those no longer told, and lets them go on a disconnect', () => {
		const told = (order: string) => ({ type: 'PullProgress', time: '2026-11-03T00:00:00Z', data: { order, attempt: 1, bytes: 5, total_bytes: 9, bytes_per_second: 1, seconds_left: 4 } });
		vi.useFakeTimers();
		try {
			hear(told('o-1'));
			expect(live.pulls['o-1']?.seconds_left).toBe(4);
			vi.advanceTimersByTime(120_001);
			hear(told('o-2'));
			expect(Object.keys(live.pulls)).toEqual(['o-2']);
			disconnectLive();
			expect(live.pulls).toEqual({});
		} finally {
			vi.useRealTimers();
		}
	});

	it('hears the step an order is at before it starts, and lets it go on a disconnect', () => {
		hear({ type: 'JobStarting', time: '2026-12-18T00:00:00Z', data: { order: 'o-1', attempt: 1, step: 'container', seconds: 5 } });
		expect(live.starting['o-1']?.step).toBe('container');
		disconnectLive();
		expect(live.starting).toEqual({});
	});

	it('hears the inputs being fetched, forgets those no longer told, and lets them go on a disconnect', () => {
		const told = (order: string) => ({ type: 'InputsFetching', time: '2026-11-03T00:00:00Z', data: { order, attempt: 1, objects: 2, objects_fetched: 1, bytes: 5, total_bytes: 9 } });
		vi.useFakeTimers();
		try {
			hear(told('o-1'));
			expect(live.fetching['o-1']?.bytes).toBe(5);
			vi.advanceTimersByTime(120_001);
			hear(told('o-2'));
			expect(Object.keys(live.fetching)).toEqual(['o-2']);
			disconnectLive();
			expect(live.fetching).toEqual({});
		} finally {
			vi.useRealTimers();
		}
	});

	it("keeps each order's readings heard, drops a point it cannot read, and lets them go on a disconnect", () => {
		const told = (data: Record<string, unknown>) => ({ type: 'OrderReadings', time: '2026-11-07T00:00:00Z', data });
		const point = { order: 'o-1', at: '2026-11-07T00:00:01Z', utilisation_pct: 90, memory_used_bytes: 6, memory_total_bytes: 10, power_w: null, temperature_c: 60 };
		hear(told(point));
		hear(told({ ...point, at: '2026-11-07T00:00:02Z', utilisation_pct: 91 }));
		hear(told({ at: '2026-11-07T00:00:03Z' }));
		expect(live.readings['o-1']?.points.map((p) => p.utilisation_pct)).toEqual([90, 91]);
		expect(Object.keys(live.readings)).toEqual(['o-1']);
		disconnectLive();
		expect(live.readings).toEqual({});
	});

	it("keeps each agent key's latest use told and lets them go on a disconnect (Windlet.Ui#164)", () => {
		hear({ type: 'KeyUsed', time: '2026-11-07T00:00:00Z', data: { key: 'k-1', last_used_at: '2026-11-07T10:00:00Z' } });
		hear({ type: 'KeyUsed', time: '2026-11-07T00:00:00Z', data: { key: 'k-1' } });
		expect(live.keyUses).toEqual({ 'k-1': '2026-11-07T10:00:00Z' });
		disconnectLive();
		expect(live.keyUses).toEqual({});
	});

	it("holds the person's workspaces as the stream tells them, ignores a frame that is not a list, and lets them go on a disconnect (Windlet.Ui#240)", () => {
		const list = [{ workspace_id: 'w-1', name: 'Lab', role: 'owner', joined_at: null, orders_queued: 0, orders_running: 1, machines_onboarding: 0 }];
		hear({ type: 'Workspaces', time: '2026-11-29T00:00:00Z', data: { workspaces: list } });
		hear({ type: 'Workspaces', time: '2026-11-29T00:00:01Z', data: { workspaces: [{ name: 'Lab' }] } });
		expect(live.workspaces).toEqual(list);
		disconnectLive();
		expect(live.workspaces).toBeNull();
	});

	it("keeps each order's log lines told and lets them go on a disconnect (Windlet.Ui#161)", () => {
		const told = (data: Record<string, unknown>) => ({ type: 'OrderLogs', time: '2026-11-07T00:00:00Z', data });
		hear(told({ order: 'o-1', lines: [{ seq: 0, stream: 'out', at: '2026-11-07T00:00:00Z', text: 'a\n' }], dropped_bytes: 0, last: false }));
		hear(told({ order: 'o-1', lines: [{ seq: 'x' }], dropped_bytes: 0, last: true }));
		expect(live.orderLogs['o-1']?.lines.map((l) => l.text)).toEqual(['a\n']);
		expect(live.orderLogs['o-1']?.last).toBe(false);
		disconnectLive();
		expect(live.orderLogs).toEqual({});
	});

	it("keeps each own node's latest readings told, in the order heard, never older ones nor ones it cannot read, and lets them go on a disconnect", () => {
		const told = (data: Record<string, unknown>) => ({ type: 'NodeReadings', time: '2026-11-07T00:00:00Z', data });
		const readings = { node: 'lab-a', observed_at: '2026-11-07T00:00:02Z', driver: '580.95', devices: [], sizes: [], build: 'abc', contract: 2, held: null };
		const before = live.told;
		hear(told(readings));
		hear(told({ ...readings, observed_at: '2026-11-07T00:00:01Z', build: 'old' }));
		hear(told({ node: 'lab-b', devices: [] }));
		expect(live.nodeReadings['lab-a']?.build).toBe('abc');
		expect(live.nodeReadings['lab-a']?.heard).toBe(live.told);
		expect(Object.keys(live.nodeReadings)).toEqual(['lab-a']);
		expect(live.told).toBeGreaterThan(before);
		disconnectLive();
		expect(live.nodeReadings).toEqual({});
	});

	it('holds the cash a fact tells and lets it go on a disconnect, so the next account never starts with it', async () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('document', {});
		const time = '2026-11-02T11:00:00.000Z';
		const fact = formatSseFrame({ id: '1', type: 'CashGranted', time, data: { balance: 5_000_000 } });
		vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(stream(fact))));

		connectLive('acc');
		await vi.waitFor(() => expect(live.cash).toEqual({ balance: 5_000_000, at: time }));

		disconnectLive();
		expect(live.cash).toBeNull();
	});

	it('notes a change to the account the stream tells and lets it go on a disconnect, so the next account never starts with it (Windlet.Ui#136)', async () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('document', {});
		const minted = formatSseFrame({ id: '7', type: 'AccountChanged', time: '2026-11-06T01:00:00.000Z', data: { event: 'ApiKeyGenerated' } });
		const set = formatSseFrame({ id: '8', type: 'AccountChanged', time: '2026-11-06T01:00:01.000Z', data: { event: 'TenantSettingSet' } });
		vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(stream(minted + set))));

		connectLive('acc');
		await vi.waitFor(() => expect(live.account).toBe('8'));
		expect(live.facts).toEqual([]);

		disconnectLive();
		expect(live.account).toBeNull();
	});

	it('notes a change to a node the stream tells and lets it go on a disconnect (Windlet.Ui#136)', async () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('document', {});
		const registered = formatSseFrame({ id: '9', type: 'NodeChanged', time: '2026-11-06T01:00:00.000Z', data: { node: 'lab-a', event: 'NodeRegistered' } });
		vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(stream(registered))));

		connectLive('acc');
		await vi.waitFor(() => expect(live.nodeChanged).toBe('9'));
		expect(live.account).toBeNull();

		disconnectLive();
		expect(live.nodeChanged).toBeNull();
	});

	it("notes an order's change and an agent's registration the stream tells, and lets both go on a disconnect (Windlet.Ui#136)", async () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('document', {});
		const resolved = formatSseFrame({ id: '10', type: 'OrderChanged', time: '2026-11-06T01:00:00.000Z', data: { order: 'o-1', event: 'InputsResolved' } });
		const listed = formatSseFrame({ id: '11', type: 'OrderChanged', time: '2026-11-06T01:00:01.000Z', data: { order: 'o-2', event: 'OutputListed' } });
		const claimed = formatSseFrame({ id: '12', type: 'RegistrationChanged', time: '2026-11-06T01:00:02.000Z', data: { status: 'claimed', agent: 'laptop', event: 'RegistrationClaimed' } });
		vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(stream(resolved + listed + claimed))));

		connectLive('acc');
		await vi.waitFor(() => expect(live.registrations).toEqual({ laptop: { id: '12', status: 'claimed' } }));
		expect(live.orderChanged).toEqual({ 'o-1': '10', 'o-2': '11' });
		expect(live.facts).toEqual([]);

		disconnectLive();
		expect(live.orderChanged).toEqual({});
		expect(live.registrations).toEqual({});
	});

	it('keeps the menu the stream tells, keeps it over a menu it cannot read, and lets it go when the stream is lost and on a disconnect', async () => {
		vi.useFakeTimers();
		let release!: () => void;
		const held = new Promise<void>((resolve) => (release = resolve));
		const answers: (() => Promise<Response>)[] = [
			() =>
				Promise.resolve(
					new Response(
						new ReadableStream<Uint8Array>({
							async start(controller) {
								controller.enqueue(new TextEncoder().encode(`retry: 1

${menu([card])}${menu([card], 7)}`));
								await held;
								controller.close();
							}
						}),
						{ status: 200, headers: { 'Content-Type': 'text/event-stream' } }
					)
				),
			() => new Promise<Response>(() => {}),
			() =>
				Promise.resolve(
					new Response(
						new ReadableStream<Uint8Array>({
							start(controller) {
								controller.enqueue(new TextEncoder().encode(`retry: 1

${menu([{ ...card, devices_free: 0 }])}`));
							}
						}),
						{ status: 200, headers: { 'Content-Type': 'text/event-stream' } }
					)
				)
		];
		const fetch = vi.fn(() => answers[fetch.mock.calls.length - 1]!());
		vi.stubGlobal('window', {});
		vi.stubGlobal('fetch', fetch);
		const seq = live.seq;
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(0);
		expect(live.menu?.own_models).toEqual([card]);
		expect(live.seq).toBe(seq);
		release();
		await vi.advanceTimersByTimeAsync(0);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(live.menu).toBeNull();
		disconnectLive();
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(0);
		expect(live.menu?.own_models?.[0]?.devices_free).toBe(0);
		disconnectLive();
		expect(live.menu).toBeNull();
	});

	it('takes a refused stream for an expired session, not a lost one: it stops asking while the session is expired and resumes from the last event once it is renewed', async () => {
		vi.useFakeTimers();
		const answers: (() => Promise<Response>)[] = [
			() => Promise.resolve(stream(`retry: 1

${queued('1', 'o-1')}`)),
			() => Promise.resolve(new Response(JSON.stringify({ error: 'Sign in to see this.' }), { status: 401 })),
			() => new Promise<Response>(() => {})
		];
		let authenticated = false;
		const events = refusedStream(answers, () => authenticated);
		const before = live.opened;
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(0);
		await vi.advanceTimersByTimeAsync(1);
		expect(session.expired).toBe(true);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(events).toHaveBeenCalledTimes(2);
		expect(connectivity.stream).toBe(false);
		expect(live.opened).toBe(before + 1);
		authenticated = true;
		await recheckSession();
		await vi.advanceTimersByTimeAsync(0);
		expect(events).toHaveBeenCalledTimes(3);
		expect(session.expired).toBe(false);
		expect((events.mock.calls[2]![1].headers as Record<string, string>)['Last-Event-ID']).toBe('1');
	});

	it('asks a stream refused while the session still holds again after a minute, never sooner and never as a lost stream', async () => {
		vi.useFakeTimers();
		const events = refusedStream(
			[() => Promise.resolve(new Response(null, { status: 403 })), () => new Promise<Response>(() => {})],
			() => true
		);
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(10);
		expect(events).toHaveBeenCalledTimes(1);
		expect(session.expired).toBe(false);
		expect(connectivity.stream).toBe(false);
		await vi.advanceTimersByTimeAsync(59_000);
		expect(events).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1_000);
		expect(events).toHaveBeenCalledTimes(2);
		expect(connectivity.stream).toBe(false);
	});

	it("asks a lost stream again after the server's retry, then twice as long on each loss up to 30 s, and from the retry again once it opens", async () => {
		vi.useFakeTimers();
		const lost = () => Promise.resolve(new Response('busy', { status: 503 }));
		const answers: (() => Promise<Response>)[] = [lost, lost, lost, lost, lost, lost, lost, () => Promise.resolve(stream('')), lost, () => new Promise<Response>(() => {})];
		const fetch = vi.fn(() => answers[fetch.mock.calls.length - 1]!());
		vi.stubGlobal('window', {});
		vi.stubGlobal('fetch', fetch);
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(0);
		expect(fetch).toHaveBeenCalledTimes(1);
		for (const [waited, calls] of [[3_000, 2], [6_000, 3], [12_000, 4], [24_000, 5], [30_000, 6], [30_000, 7], [30_000, 8], [3_000, 9], [6_000, 10]] as const) {
			await vi.advanceTimersByTimeAsync(waited - 1);
			expect(fetch).toHaveBeenCalledTimes(calls - 1);
			await vi.advanceTimersByTimeAsync(1);
			expect(fetch).toHaveBeenCalledTimes(calls);
		}
		expect(connectivity.stream).toBe(true);
	});

	it.each([
		['doubles from it up to 30 s', 5_000, [5_000, 10_000, 20_000, 30_000, 30_000]],
		['keeps it when it is longer than 30 s', 60_000, [60_000, 60_000, 60_000]],
		['doubles from 1 ms when it is 0', 0, [1, 2, 4, 8]]
	] as const)("takes the server's retry as the first wait after a loss and %s", async (_, retry, waits) => {
		vi.useFakeTimers();
		const lost = () => Promise.resolve(new Response('busy', { status: 503 }));
		const answers: (() => Promise<Response>)[] = [lost, () => Promise.resolve(stream(`retry: ${retry}\n\n`)), ...waits.map(() => lost), () => new Promise<Response>(() => {})];
		const fetch = vi.fn(() => answers[fetch.mock.calls.length - 1]!());
		vi.stubGlobal('window', {});
		vi.stubGlobal('fetch', fetch);
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(3_000);
		expect(fetch).toHaveBeenCalledTimes(2);
		for (const [i, waited] of waits.entries()) {
			if (waited > 1) await vi.advanceTimersByTimeAsync(waited - 1);
			expect(fetch).toHaveBeenCalledTimes(i + 2);
			await vi.advanceTimersByTimeAsync(1);
			expect(fetch).toHaveBeenCalledTimes(i + 3);
		}
	});

	it('logs one error for an outage, however long, and one again for the next outage after the stream opened', async () => {
		vi.useFakeTimers();
		const down = () => Promise.reject(new TypeError('network down'));
		const answers: (() => Promise<Response>)[] = [down, down, down, () => Promise.resolve(stream('')), down, down, () => new Promise<Response>(() => {})];
		const fetch = vi.fn(() => answers[fetch.mock.calls.length - 1]!());
		vi.stubGlobal('window', {});
		vi.stubGlobal('fetch', fetch);
		const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
		connectLive('acc');
		await vi.advanceTimersByTimeAsync(3_000 + 6_000 + 12_000 + 10);
		expect(fetch).toHaveBeenCalledTimes(4);
		expect(errors).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(3_000 + 6_000 + 12_000);
		expect(fetch).toHaveBeenCalledTimes(7);
		expect(errors).toHaveBeenCalledTimes(2);
	});
});
