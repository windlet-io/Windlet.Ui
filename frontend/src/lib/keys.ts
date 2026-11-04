import type { AccountKey, IssuedKey } from './apiTypes';
import { isNodeName } from './ids';

export function splitKeys(keys: AccountKey[]): { agent: AccountKey[]; nodes: AccountKey[] } {
	return { agent: keys.filter((k) => k.kind === 'agent'), nodes: keys.filter((k) => k.kind === 'node') };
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
