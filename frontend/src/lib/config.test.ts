import { describe, expect, it } from 'vitest';
import { BETA_LABEL, BRAND } from './config';

describe('beta bar', () => {
	it('names the brand', () => {
		expect(BETA_LABEL).toBe(`${BRAND} beta`);
		expect(BETA_LABEL).toBe('Windlet beta');
	});
});
