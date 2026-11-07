import type { Menu } from '#lib/apiTypes.js';
import { menuOf } from '#lib/menu.js';
import { createSseParser, toTelemetry } from '#lib/sse.js';
import { wait } from '#lib/wait.js';

const DEFAULT_RETRY_MS = 3000;
const MAX_RETRY_MS = 30_000;
const REFUSED_RETRY_MS = 60_000;

export interface ShownMenu {
	menu: Menu | null;
	unavailable: boolean;
}

export function shownMenu(heard: Menu | null, served: Menu | null, unavailable: boolean): ShownMenu {
	return heard ? { menu: heard, unavailable: false } : { menu: served, unavailable };
}

export function watchPublicMenu(url: string, told: (menu: Menu | null) => void, reread: () => Promise<unknown>): () => void {
	const controller = new AbortController();
	void run(url, told, reread, controller.signal);
	return () => controller.abort();
}

async function run(url: string, told: (menu: Menu | null) => void, reread: () => Promise<unknown>, signal: AbortSignal): Promise<void> {
	let retry = DEFAULT_RETRY_MS;
	let losses = 0;
	while (!signal.aborted) {
		let refused = false;
		try {
			const res = await fetch(url, { headers: { Accept: 'text/event-stream' }, cache: 'no-store', credentials: 'omit', signal });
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
		await reread().catch(() => undefined);
		if (signal.aborted) return;
		told(null);
		await wait(refused ? REFUSED_RETRY_MS : Math.min(Math.max(retry, 1) * 2 ** losses, Math.max(retry, MAX_RETRY_MS)), signal);
		losses += 1;
	}
}
