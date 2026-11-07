import type { Menu } from '#lib/apiTypes.js';
import { menuOf } from '#lib/menu.js';
import { createSseParser, toTelemetry } from '#lib/sse.js';
import { wait } from '#lib/wait.js';

const DEFAULT_RETRY_MS = 3000;
const MAX_RETRY_MS = 30_000;
const REFUSED_RETRY_MS = 60_000;
const READ_MS = 10_000;

export interface PublicMenuUrls {
	stream: string;
	menu: string;
}

export interface ShownMenu {
	menu: Menu | null;
	unavailable: boolean;
}

export function shownMenu(heard: Menu | null | undefined, served: Menu | null, unavailable: boolean): ShownMenu {
	if (heard === undefined) return { menu: served, unavailable };
	return heard ? { menu: heard, unavailable: false } : { menu: null, unavailable: true };
}

export function watchPublicMenu(urls: PublicMenuUrls, told: (menu: Menu | null) => void): () => void {
	const controller = new AbortController();
	void run(urls, told, controller.signal);
	return () => controller.abort();
}

async function readNow(url: string, signal: AbortSignal): Promise<Menu | null> {
	const bounded = new AbortController();
	const stop = () => bounded.abort();
	const timer = setTimeout(stop, READ_MS);
	signal.addEventListener('abort', stop);
	try {
		const res = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store', credentials: 'omit', signal: bounded.signal });
		if (!res.ok) return null;
		const data: unknown = await res.json();
		return data && typeof data === 'object' ? menuOf(data as Record<string, unknown>) : null;
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
		signal.removeEventListener('abort', stop);
	}
}

async function run(urls: PublicMenuUrls, told: (menu: Menu | null) => void, signal: AbortSignal): Promise<void> {
	let retry = DEFAULT_RETRY_MS;
	let losses = 0;
	while (!signal.aborted) {
		let refused = false;
		try {
			const res = await fetch(urls.stream, { headers: { Accept: 'text/event-stream' }, cache: 'no-store', credentials: 'omit', signal });
			if (res.ok && res.body && (res.headers.get('content-type') ?? '').includes('text/event-stream')) {
				losses = 0;
				const parser = createSseParser();
				const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
				for (;;) {
					const { value, done } = await reader.read();
					if (done) break;
					for (const frame of parser.push(value)) {
						const telemetry = toTelemetry(frame);
						const menu = telemetry?.type === 'Menu' ? menuOf(telemetry.data) : null;
						if (menu) told(menu);
					}
					retry = parser.retry ?? retry;
				}
			} else {
				refused = res.status === 429 || res.status === 503;
			}
		} catch {
			if (signal.aborted) return;
		}
		if (signal.aborted) return;
		const now = await readNow(urls.menu, signal);
		if (signal.aborted) return;
		told(now);
		await wait(refused ? REFUSED_RETRY_MS : Math.min(Math.max(retry, 1) * 2 ** losses, Math.max(retry, MAX_RETRY_MS)), signal);
		losses += 1;
	}
}
