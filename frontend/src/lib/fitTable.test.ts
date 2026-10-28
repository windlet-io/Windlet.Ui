import { describe, expect, it } from 'vitest';
import { nextFit } from './fitTable';

const table = { stacked: false, needed: 0 };

describe('a table that fits its space', () => {
	it('stays a table while its columns fit, a pixel of rounding included', () => {
		expect(nextFit(table, 900, 880)).toBe(table);
		expect(nextFit(table, 900, 901)).toBe(table);
	});

	it('stacks into cards once its columns need more than its container has, keeping the width they need', () => {
		expect(nextFit(table, 900, 1091)).toEqual({ stacked: true, needed: 1091 });
	});

	it('stays stacked until the container holds that width again, then is a table once more', () => {
		const stacked = { stacked: true, needed: 1091 };
		expect(nextFit(stacked, 1000, 1000)).toBe(stacked);
		expect(nextFit(stacked, 1091, 1091)).toEqual(table);
		expect(nextFit(stacked, 1400, 1400)).toEqual(table);
	});
});
