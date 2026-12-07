import { describe, expect, it } from 'vitest';
import type { AccountKey } from './apiTypes';
import { issueBlocked, keepKeyUse, keyLastUsed, keyUse, keyUsedOf, lastUsedShown, nodeNameOf, splitKeys, RENT_HINT } from './keys';
import { KEY_MINTED, NODE_REGISTERED } from './server/testAnswers';

const key = (label: string, kind: AccountKey['kind'], node?: string): AccountKey => ({ label, kind, ...(node ? { node } : {}), created_at: null, last_used_at: null });

describe('lastUsedShown', () => {
	const format = (iso: string | null) => iso ?? '-';
	it('says not known only when the times could not be read and the key has none', () => {
		expect(lastUsedShown(null, false, format)).toBe('not known');
		expect(lastUsedShown('2026-11-04T01:00:00Z', false, format)).toBe('2026-11-04T01:00:00Z');
	});
	it('shows the time, or that there is none, when they could', () => {
		expect(lastUsedShown(null, true, format)).toBe('-');
		expect(lastUsedShown('2026-11-04T01:00:00Z', true, format)).toBe('2026-11-04T01:00:00Z');
		expect(lastUsedShown(null, undefined, format)).toBe('-');
	});
});

describe('splitKeys', () => {
	it('tells the agent key from the node keys by kind, keeping their order', () => {
		const agent = key('order-agent', 'agent');
		const a1 = key('node-a1', 'node', 'node-a1');
		const b2 = key('node-b2', 'node', 'node-b2');
		expect(splitKeys([a1, agent, b2])).toEqual({ agent: [agent], nodes: [a1, b2] });
		expect(splitKeys([])).toEqual({ agent: [], nodes: [] });
	});
});

describe('keyUse', () => {
	it('lists what the holder of a minted key needs beside it: the header and the endpoints the answer names', () => {
		const { http, manifest } = KEY_MINTED.answer;
		expect(keyUse(KEY_MINTED.answer)).toEqual([
			{ label: 'Header', text: 'X-Api-Key' },
			{ label: 'Manifest', text: manifest },
			{ label: 'Commands', text: http.commands },
			{ label: 'Queries', text: http.queries },
			{ label: 'Events', text: http.events }
		]);
		expect(keyUse(NODE_REGISTERED.answer)).toEqual(keyUse(KEY_MINTED.answer));
	});

	it('never lists the key itself', () => {
		const lines = JSON.stringify(keyUse(KEY_MINTED.answer));
		expect(lines).not.toContain(KEY_MINTED.answer.access_token);
	});
});

describe('nodeNameOf', () => {
	it("takes a node's name as typed, trimmed and in lower case, when it has the protocol's shape", () => {
		expect(nodeNameOf('  Lab-A ')).toBe('lab-a');
		expect(nodeNameOf('node-b2')).toBe('node-b2');
	});

	it('refuses what is not a name', () => {
		for (const typed of ['', '   ', '-lab', 'lab a', 'lab_a', 'x'.repeat(65), 'läb']) expect(nodeNameOf(typed)).toBeNull();
	});
});

describe('issueBlocked', () => {
	it('refuses to mint or register while a key shown once is still on the page, since issuing another would take it off the page before it was copied', () => {
		expect(issueBlocked('mint-key', { agent: true, node: false })).toMatch(/copy the key/i);
		expect(issueBlocked('register-node', { agent: false, node: true })).toMatch(/copy the node key/i);
		expect(issueBlocked('register-node', { agent: true, node: false })).toBeNull();
		expect(issueBlocked('mint-key', { agent: false, node: true })).toBeNull();
		expect(issueBlocked('revoke-key', { agent: true, node: true })).toBeNull();
		expect(issueBlocked('revoke-node-key', { agent: true, node: true })).toBeNull();
	});
});

describe("a key's last use followed on the stream (Windlet.Ui#164)", () => {
	it('reads a KeyUsed telling, and nothing without a key or a time', () => {
		expect(keyUsedOf({ key: 'k-1', last_used_at: '2026-11-07T10:00:00Z' })).toEqual({ key: 'k-1', last_used_at: '2026-11-07T10:00:00Z' });
		expect(keyUsedOf({ key: '', last_used_at: '2026-11-07T10:00:00Z' })).toBeNull();
		expect(keyUsedOf({ key: 'k-1', last_used_at: 'soon' })).toBeNull();
		expect(keyUsedOf(null)).toBeNull();
	});

	it('keeps each key its latest use told', () => {
		let kept = keepKeyUse({}, { key: 'k-1', last_used_at: '2026-11-07T10:01:00Z' });
		kept = keepKeyUse(kept, { key: 'k-1', last_used_at: '2026-11-07T10:00:00Z' });
		expect(kept).toEqual({ 'k-1': '2026-11-07T10:01:00Z' });
	});

	it("shows an agent key's later of read and told, and a node key's its node's readings once past the key's issue", () => {
		const agent = { id: 'k-1', label: 'laptop', kind: 'agent' as const, created_at: '2026-11-01T00:00:00Z', last_used_at: '2026-11-07T09:00:00Z' };
		expect(keyLastUsed(agent, { 'k-1': '2026-11-07T10:00:00Z' }, {})).toBe('2026-11-07T10:00:00Z');
		expect(keyLastUsed(agent, { 'k-1': '2026-11-07T08:00:00Z' }, {})).toBe('2026-11-07T09:00:00Z');
		expect(keyLastUsed({ ...agent, id: 'k-2' }, { 'k-1': '2026-11-07T10:00:00Z' }, {})).toBe('2026-11-07T09:00:00Z');
		const node = { label: 'lab-a', kind: 'node' as const, node: 'lab-a', created_at: '2026-11-07T00:00:00Z', last_used_at: null };
		expect(keyLastUsed(node, {}, { 'lab-a': { observed_at: '2026-11-07T10:00:00Z' } })).toBe('2026-11-07T10:00:00Z');
		expect(keyLastUsed(node, {}, { 'lab-a': { observed_at: '2026-11-06T10:00:00Z' } })).toBeNull();
		expect(keyLastUsed(node, { 'lab-a': '2026-11-07T10:00:00Z' }, {})).toBeNull();
	});
});

describe('where a machine is brought on', () => {
	it('says an agent can rent one on the own cloud account of a person with none (Windlet.Ui#203)', () => {
		expect(RENT_HINT).toContain('rent one on your own cloud account');
		expect(RENT_HINT).toContain('give it back');
	});
});
