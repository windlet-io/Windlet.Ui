import type { Storage } from './apiTypes';
import { isStorageKey, OWN_FILE_MAX } from './playground';

export const STORAGE_LIMIT = 1000;

export function usedShare(storage: Pick<Storage, 'used_bytes' | 'quota_bytes'>): number | null {
	return storage.quota_bytes > 0 ? storage.used_bytes / storage.quota_bytes : null;
}

const UNDER = /^[A-Za-z0-9._\-/]{1,256}$/;

export function underOf(asked: string | null): string | null {
	return asked && UNDER.test(asked) && !asked.startsWith('orders/') ? asked : null;
}

export function filesUnder<T extends { key: string }>(objects: T[], under: string | null): T[] {
	if (!under) return objects;
	return objects.filter((o) => (under.endsWith('/') ? o.key.startsWith(under) : o.key === under));
}

export function outputsCut(storage: Pick<Storage, 'outputs'>): boolean {
	return (storage.outputs?.length ?? 0) >= STORAGE_LIMIT;
}

const MODEL_RESULTS = /^orders\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/.+\/results\.md$/;

export function isModelResultsKey(key: string): boolean {
	return MODEL_RESULTS.test(key) && isStorageKey(key.slice('orders/'.length));
}

export function uploadFault(key: string, bytes: number | null): string | null {
	if (bytes === null) return 'Choose a file.';
	if (bytes < 1) return 'The file is empty.';
	if (bytes > OWN_FILE_MAX) return 'This page uploads files up to 1 GiB; an agent uploads larger ones in parts.';
	if (!isStorageKey(key) && !isModelResultsKey(key))
		return "The key is a path such as models/checkpoint.pt: letters, digits, dots, hyphens, underscores and slashes, never under orders/ but for a model's results, orders/<order>/<model folder>/results.md.";
	return null;
}
