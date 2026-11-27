import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSseParser, toEnvelope, toTelemetry } from '#lib/sse.js';
import { buildTimeline, MOCK_OWN_HOLDS } from '#lib/mockTimeline.js';
import { mockEventStream } from './mockStream';

async function readFor(stream: ReadableStream<Uint8Array>, ms: number) {
	const reader = stream.getReader();
	const decoder = new TextDecoder();
	const parser = createSseParser();
	const frames: ReturnType<typeof parser.push> = [];
	const pump = (async () => {
		for (;;) {
			const { value, done } = await reader.read();
			if (done) return;
			frames.push(...parser.push(decoder.decode(value, { stream: true })));
		}
	})();
	await vi.advanceTimersByTimeAsync(ms);
	return { frames, parser, pump };
}

describe('mockEventStream', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('replays the whole timeline as CloudEvent frames, with a retry', async () => {
		const abort = new AbortController();
		const { frames, parser, pump } = await readFor(mockEventStream(null, abort.signal), 90_000);
		abort.abort();
		await pump;
		expect(parser.retry).toBe(3000);
		const types = frames.filter((f) => f.id !== null).map(toEnvelope).map((e) => e?.type);
		expect(types).toEqual(buildTimeline(0).map((s) => s.event.type));
	});

	it('resumes after the Last-Event-ID it is given', async () => {
		const abort = new AbortController();
		const { frames, pump } = await readFor(mockEventStream('5', abort.signal), 90_000);
		abort.abort();
		await pump;
		const facts = frames.filter((f) => f.id !== null);
		expect(facts[0]?.id).toBe('6');
		expect(facts.map((f) => f.id)).toEqual(buildTimeline(0).slice(5).map((s) => s.event.id));
	});

	it('tells the menu as telemetry on opening, takes the own card of the mock order while it runs and frees it after', async () => {
		const abort = new AbortController();
		const { frames, pump } = await readFor(mockEventStream(null, abort.signal), 90_000);
		abort.abort();
		await pump;
		const menus = frames.map(toTelemetry).filter((t) => t?.type === 'Menu');
		const medium = menus.map((m) => (m!.data.sizes as { name: string; available_now: boolean }[]).find((s) => s.name === MOCK_OWN_HOLDS.size)?.available_now);
		expect(medium).toEqual([true, false, true]);
		const free = menus.map((m) => (m!.data.own_models as { devices_free: number }[])[0]?.devices_free);
		expect(free).toEqual([1, 0, 1]);
	});
});
