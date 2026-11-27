import type { Menu } from '#lib/apiTypes.js';
import { buildTimeline, MOCK_OWN_HOLDS } from '#lib/mockTimeline.js';
import { formatSseFrame } from '#lib/sse.js';
import { mockMenu } from './mockData';

const RETRY_MS = 3000;
const KEEPALIVE_MS = 15_000;

function menuFrame(taken: string | null): string {
	const menu: Menu = mockMenu();
	const sizes = menu.sizes.map((s) => (s.name === taken ? { ...s, available_now: false, short_of: ['booked'] } : s));
	const own_models = taken ? menu.own_models?.map((m) => ({ ...m, devices_free: 0 })) : menu.own_models;
	return `data: ${JSON.stringify({ specversion: '1.0', source: 'io.windlet.platform', type: 'Menu', time: new Date().toISOString(), data: { ...menu, sizes, own_models } })}\n\n`;
}

export function mockEventStream(lastEventId: string | null, signal: AbortSignal): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder();
	const timeline = buildTimeline(Date.now());
	const after = Math.max(0, Number.parseInt(lastEventId ?? '', 10) || 0);
	const base = timeline[after - 1]?.at ?? 0;
	const pending = timeline.slice(after);
	const timers: ReturnType<typeof setTimeout>[] = [];
	let keepalive: ReturnType<typeof setInterval> | null = null;
	const stop = () => {
		timers.forEach(clearTimeout);
		if (keepalive) clearInterval(keepalive);
		keepalive = null;
	};
	return new ReadableStream<Uint8Array>({
		start(controller) {
			const send = (text: string) => {
				try {
					controller.enqueue(encoder.encode(text));
				} catch {
					stop();
				}
			};
			send(`retry: ${RETRY_MS}\n\n`);
			send(menuFrame(base >= MOCK_OWN_HOLDS.from && base < MOCK_OWN_HOLDS.until ? MOCK_OWN_HOLDS.size : null));
			if (base < MOCK_OWN_HOLDS.from) timers.push(setTimeout(() => send(menuFrame(MOCK_OWN_HOLDS.size)), MOCK_OWN_HOLDS.from - base));
			if (base < MOCK_OWN_HOLDS.until) timers.push(setTimeout(() => send(menuFrame(null)), MOCK_OWN_HOLDS.until - base));
			for (const step of pending) timers.push(setTimeout(() => send(formatSseFrame(step.event)), Math.max(0, step.at - base)));
			keepalive = setInterval(() => send(': keepalive\n\n'), KEEPALIVE_MS);
			signal.addEventListener('abort', () => {
				stop();
				try {
					controller.close();
				} catch {
					return;
				}
			});
		},
		cancel() {
			stop();
		}
	});
}
