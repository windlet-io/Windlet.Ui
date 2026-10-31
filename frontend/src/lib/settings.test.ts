import { describe, expect, it } from 'vitest';
import type { AccountSetting } from './apiTypes';
import { settingLine, valueLabel } from './settings';

const ME = '00000000-0000-4000-8000-000000000001';

const upgrades: AccountSetting = {
	name: 'node.upgrades',
	label: "How the account's nodes upgrade",
	description: 'manual or automatic',
	values: ['manual', 'automatic'],
	value: 'manual',
	default: 'manual',
	is_default: true,
	set_by: null,
	set_at: null
};

describe('an account setting', () => {
	it('says a value nobody chose is the default', () => {
		expect(settingLine(upgrades, ME)).toBe('manual, the default: nobody has chosen yet.');
	});

	it('says who chose a value, this account or the platform', () => {
		const chosen = { ...upgrades, value: 'automatic', is_default: false, set_by: ME, set_at: '2026-10-31T18:22:44Z' };
		expect(settingLine(chosen, ME)).toMatch(/^automatic, set by this account .+\.$/);
		expect(settingLine({ ...chosen, set_by: 'platform-001' }, ME)).toMatch(/^automatic, set by the platform /);
	});

	it('marks the default among the values', () => {
		expect(upgrades.values.map((v) => valueLabel(upgrades, v))).toEqual(['manual (default)', 'automatic']);
	});
});
