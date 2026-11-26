import { describe, expect, it } from 'vitest';
import { endAsk } from './workspaceEnd';

describe('ending a workspace', () => {
	it("asks its owner to hand it over first, since the card's own words are behind its (i)", () => {
		const asked = endAsk(true, 'Lab');
		expect(asked.title).toBe('Close Lab?');
		expect(asked.warning).toContain('Hand it over first if it should go on without you.');
		expect(asked.warning).toContain('It cannot be undone.');
	});

	it('tells a member leaving that only a new invitation brings them back', () => {
		const asked = endAsk(false, 'Lab');
		expect(asked.title).toBe('Leave Lab?');
		expect(asked.warning).toContain('It stops opening to you and your agents.');
		expect(asked.confirmLabel).toBe('Leave');
	});
});
