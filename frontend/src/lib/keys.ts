import type { AccountKey, IssuedKey } from './apiTypes';
import { isNodeName } from './ids';

export function splitKeys(keys: AccountKey[]): { agent: AccountKey[]; nodes: AccountKey[] } {
	return { agent: keys.filter((k) => k.kind === 'agent'), nodes: keys.filter((k) => k.kind === 'node') };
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

export function nodeNameOf(typed: string): string | null {
	const name = typed.trim().toLowerCase();
	return isNodeName(name) ? name : null;
}
