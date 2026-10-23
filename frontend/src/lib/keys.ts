import type { AccountKey } from './apiTypes';

export function splitKeys(keys: AccountKey[]): { agent: AccountKey[]; nodes: AccountKey[] } {
	return { agent: keys.filter((k) => k.kind === 'agent'), nodes: keys.filter((k) => k.kind === 'node') };
}
