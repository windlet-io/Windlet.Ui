import { isDirectoryProvider, type DirectoryProvider } from '#lib/directory.js';

class Directory {
	offered = $state.raw<DirectoryProvider[]>([]);
	connected = $state.raw<DirectoryProvider[]>([]);
	asks = $state<Record<string, DirectoryProvider>>({});
}

export const directory = new Directory();

export async function loadOffered(): Promise<void> {
	try {
		const res = await fetch('/signin', { headers: { Accept: 'application/json' } });
		if (!res.ok) return;
		const read = (await res.json()) as { providers?: unknown[]; connected?: unknown[] };
		directory.offered = (read.providers ?? []).filter(isDirectoryProvider);
		directory.connected = (read.connected ?? []).filter(isDirectoryProvider);
	} catch {
		return;
	}
}

export function noteDirectoryAsked(path: string, provider: unknown): void {
	const account = path.match(/^\/accounts\/([^/?]+)/)?.[1];
	if (account && isDirectoryProvider(provider)) directory.asks[decodeURIComponent(account)] = provider;
}
