import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Menu } from '#lib/apiTypes.js';
import { watchPublicMenu } from './publicMenu';

const URL_ = 'https://windlet.io/api/best/public/events/stream';
const small = (available_now: boolean) => ({ name: 'small', memory_bytes: 8589934592, compute: { api: 'cuda', version: '12' }, share: 1, price_per_second: 0.00004, offered: true, available_now });
const menuFrame = (available_now: boolean): string =>
	`data: ${JSON.stringify({ specversion: '1.0', source: 'io.windlet.platform', type: 'Menu', time: '2026-11-07T10:00:00Z', data: { cloud: 'windlet', currency: 'EUR', sizes: [small(available_now)] } })}\n\n`;

function stream(text: string): Response {
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new TextEncoder().encode(text));
			controller.close();
		}
	});
	return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

function answering(answers: (() => Promise<Response>)[]) {
	const fetch = vi.fn((_url: string, _init: RequestInit) => (answers[fetch.mock.calls.length - 1] ?? (() => new Promise<Response>(() => {})))());
	vi.stubGlobal('fetch', fetch);
	return fetch;
}

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('the public menu stream', () => {
	it('tells each menu the stream carries, with no credential, and nothing else it carries', async () => {
		vi.useFakeTimers();
		const fact = `id: 7\ndata: ${JSON.stringify({ specversion: '1.0', id: 'x', type: 'JobQueued', time: '2026-11-07T10:00:00Z', data: {} })}\n\n`;
		const other = `data: ${JSON.stringify({ specversion: '1.0', type: 'NodeReadings', time: '2026-11-07T10:00:00Z', data: {} })}\n\n`;
		const fetch = answering([() => Promise.resolve(stream(`: listening on the menu\n\n${menuFrame(true)}${fact}${other}${menuFrame(false)}`))]);
		const told: Menu[] = [];
		const stop = watchPublicMenu(URL_, (menu) => told.push(menu));
		await vi.advanceTimersByTimeAsync(0);
		expect(told.map((m) => m.sizes[0]!.available_now)).toEqual([true, false]);
		const [url, init] = fetch.mock.calls[0]!;
		expect(url).toBe(URL_);
		expect(init.credentials).toBe('omit');
		expect(new Headers(init.headers).get('Accept')).toBe('text/event-stream');
		stop();
	});

	it('opens the stream again after it ends, at the retry it said, and backs off while it cannot be opened', async () => {
		vi.useFakeTimers();
		const fetch = answering([
			() => Promise.resolve(stream(`retry: 1000\n\n${menuFrame(true)}`)),
			() => Promise.reject(new TypeError('network down')),
			() => Promise.resolve(new Response('<html>a captive portal</html>', { status: 200, headers: { 'Content-Type': 'text/html' } })),
			() => Promise.resolve(stream(menuFrame(false)))
		]);
		const told: boolean[] = [];
		const stop = watchPublicMenu(URL_, (menu) => told.push(menu.sizes[0]!.available_now));
		await vi.advanceTimersByTimeAsync(0);
		expect(fetch).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1000);
		expect(fetch).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(1999);
		expect(fetch).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(3);
		await vi.advanceTimersByTimeAsync(4000);
		expect(fetch).toHaveBeenCalledTimes(4);
		expect(told).toEqual([true, false]);
		stop();
	});

	it('waits a minute before opening again when the platform has no room for another stream', async () => {
		vi.useFakeTimers();
		const fetch = answering([
			() => Promise.resolve(new Response('{"error":{"code":"TOO_MANY_STREAMS"}}', { status: 429 })),
			() => Promise.resolve(stream(menuFrame(true)))
		]);
		const stop = watchPublicMenu(URL_, () => {});
		await vi.advanceTimersByTimeAsync(0);
		await vi.advanceTimersByTimeAsync(59_999);
		expect(fetch).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(2);
		stop();
	});

	it('stops when the page goes, opening nothing more', async () => {
		vi.useFakeTimers();
		const fetch = answering([() => Promise.resolve(stream(menuFrame(true)))]);
		const stop = watchPublicMenu(URL_, () => {});
		await vi.advanceTimersByTimeAsync(0);
		stop();
		await vi.advanceTimersByTimeAsync(120_000);
		expect(fetch).toHaveBeenCalledTimes(1);
	});
});
