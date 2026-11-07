import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Menu, Size } from '#lib/apiTypes.js';
import { shownMenu, watchPublicMenu } from './publicMenu';

type Answer = (init: RequestInit) => Promise<Response>;

const URLS = { stream: 'https://windlet.io/api/best/public/events/stream', menu: 'https://windlet.io/api/best/public/queries/get-menu' };
const small = (available_now: boolean): Size => ({ name: 'small', memory_bytes: 8589934592, compute: { api: 'cuda', version: '12' }, share: 1, price_per_second: 0.00004, offered: true, available_now });
const menuOfSmall = (available_now: boolean): Menu => ({ cloud: 'windlet', currency: 'EUR', sizes: [small(available_now)] });
const menuFrame = (available_now: boolean): string =>
	`data: ${JSON.stringify({ specversion: '1.0', source: 'io.windlet.platform', type: 'Menu', time: '2026-11-07T10:00:00Z', data: menuOfSmall(available_now) })}\n\n`;
const menuAnswer =
	(available_now: boolean): Answer =>
	() =>
		Promise.resolve(new Response(JSON.stringify(menuOfSmall(available_now)), { status: 200, headers: { 'Content-Type': 'application/json' } }));
const never: Answer = () => new Promise<Response>(() => {});

function stream(text: string): Response {
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new TextEncoder().encode(text));
			controller.close();
		}
	});
	return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

function answering(streams: Answer[], menus: Answer[] = []) {
	let opened = 0;
	let read = 0;
	const fetch = vi.fn((url: string, init: RequestInit) => (url === URLS.menu ? (menus[read++] ?? never) : (streams[opened++] ?? never))(init));
	vi.stubGlobal('fetch', fetch);
	const calls = (url: string) => fetch.mock.calls.filter(([u]) => u === url);
	return { fetch, opens: () => calls(URLS.stream), reads: () => calls(URLS.menu) };
}

const availability = (menu: Menu | null) => (menu ? menu.sizes[0]!.available_now : 'unavailable');

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('the public menu stream', () => {
	it('tells each menu the stream carries, with no credential, and nothing else it carries', async () => {
		vi.useFakeTimers();
		const fact = `id: 7\ndata: ${JSON.stringify({ specversion: '1.0', id: 'x', type: 'JobQueued', time: '2026-11-07T10:00:00Z', data: {} })}\n\n`;
		const other = `data: ${JSON.stringify({ specversion: '1.0', type: 'NodeReadings', time: '2026-11-07T10:00:00Z', data: {} })}\n\n`;
		const { opens } = answering([() => Promise.resolve(stream(`: listening on the menu\n\n${menuFrame(true)}${fact}${other}${menuFrame(false)}`))]);
		const told: (boolean | string)[] = [];
		const stop = watchPublicMenu(URLS, (menu) => told.push(availability(menu)));
		await vi.advanceTimersByTimeAsync(0);
		expect(told).toEqual([true, false]);
		const [url, init] = opens()[0]!;
		expect(url).toBe(URLS.stream);
		expect(init.credentials).toBe('omit');
		expect(new Headers(init.headers).get('Accept')).toBe('text/event-stream');
		stop();
	});

	it('on every loss reads the menu as it is now, with no credential, and tells it, so what shows while it reconnects is current', async () => {
		vi.useFakeTimers();
		const { reads } = answering([() => Promise.resolve(stream(menuFrame(true)))], [menuAnswer(false)]);
		const told: (boolean | string)[] = [];
		const stop = watchPublicMenu(URLS, (menu) => told.push(availability(menu)));
		await vi.advanceTimersByTimeAsync(0);
		expect(told).toEqual([true, false]);
		expect(reads()[0]![1].credentials).toBe('omit');
		stop();
	});

	it('tells the menu unavailable when it cannot be read after a loss, never the one the page was served', async () => {
		vi.useFakeTimers();
		answering(
			[() => Promise.resolve(stream(menuFrame(true))), () => Promise.reject(new TypeError('network down'))],
			[() => Promise.reject(new TypeError('network down')), () => Promise.resolve(new Response('<html>a captive portal</html>', { status: 200 }))]
		);
		const told: (boolean | string)[] = [];
		const stop = watchPublicMenu(URLS, (menu) => told.push(availability(menu)));
		await vi.advanceTimersByTimeAsync(0);
		expect(told).toEqual([true, 'unavailable']);
		await vi.advanceTimersByTimeAsync(3000);
		expect(told).toEqual([true, 'unavailable', 'unavailable']);
		stop();
	});

	it('gives up a read that hangs after ten seconds, tells the menu unavailable and opens the stream again', async () => {
		vi.useFakeTimers();
		const hangs: Answer = (init) => new Promise<Response>((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)));
		const { opens } = answering([() => Promise.resolve(stream(menuFrame(true)))], [hangs]);
		const told: (boolean | string)[] = [];
		const stop = watchPublicMenu(URLS, (menu) => told.push(availability(menu)));
		await vi.advanceTimersByTimeAsync(9_999);
		expect(told).toEqual([true]);
		await vi.advanceTimersByTimeAsync(1);
		expect(told).toEqual([true, 'unavailable']);
		await vi.advanceTimersByTimeAsync(3000);
		expect(opens()).toHaveLength(2);
		stop();
	});

	it('opens the stream again after it ends, at the retry it said, and backs off while it cannot be opened', async () => {
		vi.useFakeTimers();
		const { opens } = answering(
			[
				() => Promise.resolve(stream(`retry: 1000\n\n${menuFrame(true)}`)),
				() => Promise.reject(new TypeError('network down')),
				() => Promise.resolve(new Response('<html>a captive portal</html>', { status: 200, headers: { 'Content-Type': 'text/html' } })),
				() => Promise.resolve(stream(menuFrame(false)))
			],
			[menuAnswer(true), menuAnswer(true), menuAnswer(true)]
		);
		const stop = watchPublicMenu(URLS, () => {});
		await vi.advanceTimersByTimeAsync(0);
		expect(opens()).toHaveLength(1);
		await vi.advanceTimersByTimeAsync(1000);
		expect(opens()).toHaveLength(2);
		await vi.advanceTimersByTimeAsync(1999);
		expect(opens()).toHaveLength(2);
		await vi.advanceTimersByTimeAsync(1);
		expect(opens()).toHaveLength(3);
		await vi.advanceTimersByTimeAsync(4000);
		expect(opens()).toHaveLength(4);
		stop();
	});

	it('waits a minute before opening again when the platform has no room for another stream', async () => {
		vi.useFakeTimers();
		const { opens } = answering([() => Promise.resolve(new Response('{"error":{"code":"TOO_MANY_STREAMS"}}', { status: 429 })), () => Promise.resolve(stream(menuFrame(true)))], [menuAnswer(true)]);
		const stop = watchPublicMenu(URLS, () => {});
		await vi.advanceTimersByTimeAsync(0);
		await vi.advanceTimersByTimeAsync(59_999);
		expect(opens()).toHaveLength(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(opens()).toHaveLength(2);
		stop();
	});

	it('shows the stream menu over the one the page was served, the served one while it has told none, and unavailable when it could read none', () => {
		const served: Menu = { cloud: 'windlet', currency: 'EUR', sizes: [] };
		const heard = menuOfSmall(false);
		expect(shownMenu(heard, served, false)).toEqual({ menu: heard, unavailable: false });
		expect(shownMenu(heard, null, true)).toEqual({ menu: heard, unavailable: false });
		expect(shownMenu(undefined, served, false)).toEqual({ menu: served, unavailable: false });
		expect(shownMenu(undefined, null, true)).toEqual({ menu: null, unavailable: true });
		expect(shownMenu(null, served, false)).toEqual({ menu: null, unavailable: true });
	});

	it('stops when the page goes, opening nothing more', async () => {
		vi.useFakeTimers();
		const { fetch } = answering([never]);
		const stop = watchPublicMenu(URLS, () => {});
		await vi.advanceTimersByTimeAsync(0);
		stop();
		await vi.advanceTimersByTimeAsync(120_000);
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it('stops when the page goes while it reads the menu after a loss, telling nothing more and opening nothing more', async () => {
		vi.useFakeTimers();
		let answer: (res: Response) => void = () => {};
		const { fetch } = answering([() => Promise.resolve(stream(menuFrame(true)))], [() => new Promise<Response>((resolve) => (answer = resolve))]);
		const told: (boolean | string)[] = [];
		const stop = watchPublicMenu(URLS, (menu) => told.push(availability(menu)));
		await vi.advanceTimersByTimeAsync(0);
		stop();
		answer(new Response(JSON.stringify(menuOfSmall(false)), { status: 200 }));
		await vi.advanceTimersByTimeAsync(120_000);
		expect(told).toEqual([true]);
		expect(fetch).toHaveBeenCalledTimes(2);
	});
});
