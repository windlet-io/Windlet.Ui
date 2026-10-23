import { afterEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ recheck: 0 }));

vi.mock('./session.svelte', () => ({
	recheckSession: () => {
		calls.recheck += 1;
		return Promise.resolve();
	}
}));

const { connectLive, disconnectLive, live } = await import('./live.svelte');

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
});
