import { describe, expect, it } from 'vitest';
import { BETA_LABEL, BRAND, SHOW_BETA_BAR } from './config';

describe('beta bar', () => {
	it('is shown on every page', () => {
		expect(SHOW_BETA_BAR).toBe(true);
	});

	it('names the brand and no other product', () => {
		expect(BETA_LABEL).toBe('Windlet beta');
		expect(BETA_LABEL.startsWith(BRAND)).toBe(true);
		expect(BETA_LABEL.toLowerCase()).not.toContain('dotquant');
	});
});
