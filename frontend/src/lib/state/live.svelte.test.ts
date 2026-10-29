import { afterEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ recheck: 0 }));

vi.mock('./session.svelte', () => ({
	recheckSession: () => {
		calls.recheck += 1;
		return Promise.resolve();
	}
}));

const { connectLive, disconnectLive, live } = await import('./live.svelte');
const { formatSseFrame } = await import('#lib/sse.js');

const menu = (sizes: unknown[]): string =>
	`data: ${JSON.stringify({ specversion: '1.0', source: 'io.windlet.platform', type: 'Menu', time: '2026-10-29T10:00:00Z', data: { cloud: 'windlet', currency: 'EUR', sizes } })}

`;

const small = { name: 'small', memory_bytes: 8589934592, compute: { api: 'cuda', version: '12' }, share: 1, price_per_second: 0.00004, offered: true, available_now: true };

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

afterEach(() => {
	disconnectLive();
	vi.unstubAllGlobals();
});

describe('the live stream', () => {
	it('counts each open of the stream, not a refused, failed or non-stream connection, and keeps the count when disconnected', async () => {
		const answers: (() => Promise<Response>)[] = [
			() => Promise.resolve(stream('retry: 1\n\n')),
			() => Promise.resolve(new Response(null, { status: 401 })),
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
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
		await vi.waitFor(() => expect(live.opened).toBe(before + 1));
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(7), { timeout: 100 });
		expect(live.opened).toBe(before + 2);
		expect(calls.recheck).toBe(1);
		disconnectLive();
		expect(live.opened).toBe(before + 2);
	});

	it('numbers the facts it receives on and on, across a reconnect and a disconnect, while a disconnect empties them', async () => {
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
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3), { timeout: 100 });
		expect(live.facts.map((f) => f.seq)).toEqual([before + 1, before + 2, before + 3]);
		expect(live.seq).toBe(before + 3);
		disconnectLive();
		expect(live.facts).toEqual([]);
		expect(live.seq).toBe(before + 3);
		connectLive('acc');
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(5), { timeout: 100 });
		expect(live.facts.map((f) => [f.data.order, f.seq])).toEqual([['o-4', before + 4]]);
		expect(live.seq).toBe(before + 4);
	});

	it('keeps the menu the stream tells, keeps it over a menu it cannot read, and lets it go when the stream is lost and on a disconnect', async () => {
		let release!: () => void;
		const held = new Promise<void>((resolve) => (release = resolve));
		const answers: (() => Promise<Response>)[] = [
			() =>
				Promise.resolve(
					new Response(
						new ReadableStream<Uint8Array>({
							async start(controller) {
								controller.enqueue(new TextEncoder().encode(`retry: 1

${menu([small])}${menu([{ name: 'small' }])}`));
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

${menu([{ ...small, available_now: false }])}`));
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
		await vi.waitFor(() => expect(live.menu?.sizes).toEqual([small]), { timeout: 100 });
		expect(live.seq).toBe(seq);
		release();
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2), { timeout: 100 });
		expect(live.menu).toBeNull();
		disconnectLive();
		connectLive('acc');
		await vi.waitFor(() => expect(live.menu?.sizes[0]?.available_now).toBe(false), { timeout: 100 });
		disconnectLive();
		expect(live.menu).toBeNull();
	});
});
