import { noteDirectoryAsked } from './state/directory.svelte';
import { recordAction } from './support';

export class OwnFetchError extends Error {
	constructor(
		public readonly status: number,
		message: string
	) {
		super(message);
		this.name = 'OwnFetchError';
	}
}

export async function fetchOwn<T>(path: string): Promise<T> {
	const res = await fetch(path, { cache: 'no-store', credentials: 'include', headers: { Accept: 'application/json' } });
	if (!res.ok) {
		const body = (await res.json().catch(() => null)) as { error?: string; signInWith?: unknown } | null;
		if (body?.signInWith) noteDirectoryAsked(path, body.signInWith);
		throw new OwnFetchError(res.status, body?.error ?? `HTTP ${res.status}`);
	}
	return (await res.json()) as T;
}

function actionOf(body: unknown): string | null {
	const action = (body as { action?: unknown } | null)?.action;
	return typeof action === 'string' ? action : null;
}

export async function postOwn<T>(path: string, body: unknown, record = true, signal?: AbortSignal): Promise<T> {
	const action = actionOf(body);
	if (action && record) recordAction(action);
	const res = await fetch(path, {
		method: 'POST',
		cache: 'no-store',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify(body),
		signal
	});
	if (!res.ok) {
		const refused = (await res.json().catch(() => null)) as { error?: string; signInWith?: unknown } | null;
		if (refused?.signInWith) noteDirectoryAsked(path, refused.signInWith);
		throw new OwnFetchError(res.status, refused?.error ?? `HTTP ${res.status}`);
	}
	return (await res.json()) as T;
}
