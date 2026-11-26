import { describe, expect, it } from 'vitest';
import { stopAsk, stoppable } from './stopOrder';

describe('stopping an order', () => {
	it('offers Stop for every order that has not ended, queued ones among them, as stop-job takes them', () => {
		expect(stoppable({ phase: 'queued', ended_at: null })).toBe(true);
		expect(stoppable({ phase: 'pulling', ended_at: null })).toBe(true);
		expect(stoppable({ phase: 'running', ended_at: null })).toBe(true);
	});

	it('offers no Stop for an ended order, which stop-job refuses', () => {
		expect(stoppable({ phase: 'ended', ended_at: '2026-11-26T10:00:00Z' })).toBe(false);
		expect(stoppable({ phase: 'running', ended_at: '2026-11-26T10:00:00Z' })).toBe(false);
	});

	it('says a queued order ends at once, and a started one when its node has stopped it', () => {
		expect(stopAsk({ phase: 'queued' }).says).toContain('ends at once');
		for (const phase of ['pulling', 'running'] as const) {
			const asked = stopAsk({ phase });
			expect(asked.says).toContain('Its node is told to stop it');
			expect(asked.says).not.toContain('at once');
		}
		expect(stopAsk({ phase: 'queued' }).confirmLabel).toBe('Stop it');
	});
});
