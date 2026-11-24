import type { Storage } from './apiTypes';
import { isStorageKey, OWN_FILE_MAX } from './playground';

export function usedShare(storage: Pick<Storage, 'used_bytes' | 'quota_bytes'>): number {
	return storage.quota_bytes > 0 ? Math.min(1, storage.used_bytes / storage.quota_bytes) : 1;
}

export function uploadFault(key: string, bytes: number | null): string | null {
	if (bytes === null) return 'Choose a file.';
	if (bytes < 1) return 'The file is empty.';
	if (bytes > OWN_FILE_MAX) return 'This page uploads files up to 1 GiB; an agent uploads larger ones in parts.';
	if (!isStorageKey(key)) return 'The key is a path such as models/checkpoint.pt: letters, digits, dots, hyphens, underscores and slashes, never under orders/.';
	return null;
}
