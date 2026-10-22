import { describe, expect, it } from 'vitest';
import { isAccountId, isNodeName } from './ids';

describe('ids', () => {
	it('takes an account id as an opaque token of the backend', () => {
		expect(isAccountId('00000000-0000-4000-8000-000000000001')).toBe(true);
		expect(isAccountId('acc_7Hk2')).toBe(true);
		expect(isAccountId('')).toBe(false);
		expect(isAccountId('../etc')).toBe(false);
		expect(isAccountId('a'.repeat(65))).toBe(false);
		expect(isAccountId(undefined)).toBe(false);
	});

	it('takes a node name in the protocol name shape', () => {
		expect(isNodeName('node-a1')).toBe(true);
		expect(isNodeName('Node-A1')).toBe(false);
		expect(isNodeName('-node')).toBe(false);
	});
});
