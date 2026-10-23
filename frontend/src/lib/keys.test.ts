import { describe, expect, it } from 'vitest';
import type { AccountKey } from './apiTypes';
import { splitKeys } from './keys';

const key = (label: string, kind: AccountKey['kind'], node?: string): AccountKey => ({ label, kind, ...(node ? { node } : {}), created_at: null, last_used_at: null });

describe('splitKeys', () => {
	it('tells the agent key from the node keys by kind, keeping their order', () => {
		const agent = key('order-agent', 'agent');
		const a1 = key('node-a1', 'node', 'node-a1');
		const b2 = key('node-b2', 'node', 'node-b2');
		expect(splitKeys([a1, agent, b2])).toEqual({ agent: [agent], nodes: [a1, b2] });
		expect(splitKeys([])).toEqual({ agent: [], nodes: [] });
	});
});
