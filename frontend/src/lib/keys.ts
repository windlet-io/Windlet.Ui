import type { AccountKey, IssuedKey } from './apiTypes';
import { isNodeName } from './ids';

export function splitKeys(keys: AccountKey[]): { agent: AccountKey[]; nodes: AccountKey[] } {
	return { agent: keys.filter((k) => k.kind === 'agent'), nodes: keys.filter((k) => k.kind === 'node') };
}

export interface KeyUsedTold {
	key: string;
	last_used_at: string;
}

export function keyUsedOf(data: unknown): KeyUsedTold | null {
	if (!data || typeof data !== 'object') return null;
	const d = data as Record<string, unknown>;
	if (typeof d.key !== 'string' || d.key === '' || typeof d.last_used_at !== 'string' || Number.isNaN(Date.parse(d.last_used_at))) return null;
	return { key: d.key, last_used_at: d.last_used_at };
}

export function keepKeyUse(kept: Record<string, string>, told: KeyUsedTold): Record<string, string> {
	const was = kept[told.key];
	return was && Date.parse(was) >= Date.parse(told.last_used_at) ? kept : { ...kept, [told.key]: told.last_used_at };
}

function later(a: string | null, b: string | null | undefined): string | null {
	if (!b) return a;
	if (!a) return b;
	return Date.parse(b) > Date.parse(a) ? b : a;
}

export function keyLastUsed(key: AccountKey, uses: Record<string, string>, readings: Record<string, { observed_at: string }>): string | null {
	if (key.kind === 'agent') return later(key.last_used_at, key.id ? uses[key.id] : undefined);
	const seen = key.node ? readings[key.node]?.observed_at : undefined;
	if (!seen || (key.created_at && Date.parse(seen) < Date.parse(key.created_at))) return key.last_used_at;
	return later(key.last_used_at, seen);
}

export function lastUsedShown(lastUsedAt: string | null, known: boolean | undefined, format: (iso: string | null) => string): string {
	return known === false && !lastUsedAt ? 'not known' : format(lastUsedAt);
}

export interface KeyUse {
	label: string;
	text: string;
}

export function keyUse(answer: IssuedKey): KeyUse[] {
	return [
		{ label: 'Header', text: answer.auth_header },
		{ label: 'Manifest', text: answer.manifest },
		{ label: 'Commands', text: answer.http.commands },
		{ label: 'Queries', text: answer.http.queries },
		{ label: 'Events', text: answer.http.events }
	];
}

export function issueBlocked(action: string, shown: { agent: boolean; node: boolean }): string | null {
	if (action === 'mint-key' && shown.agent) return 'Copy the key shown above first, then confirm you have it.';
	if (action === 'register-node' && shown.node) return 'Copy the node key shown above first, then confirm you have it.';
	return null;
}

export function nodeNameOf(typed: string): string | null {
	const name = typed.trim().toLowerCase();
	return isNodeName(name) ? name : null;
}

export const RENT_HINT = 'No machine of your own? Your agent can rent one on your own cloud account, bring it on and give it back when the work is done.';
