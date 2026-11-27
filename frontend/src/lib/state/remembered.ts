import { pageSizeOf } from '#lib/paging.js';

export const CHOICE_PREFIX = 'windlet-choice:';

export function readChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
	try {
		const stored = localStorage.getItem(CHOICE_PREFIX + key);
		return allowed.find((a) => a === stored) ?? fallback;
	} catch {
		return fallback;
	}
}

export function readText(key: string): string | null {
	try {
		return localStorage.getItem(CHOICE_PREFIX + key);
	} catch {
		return null;
	}
}

export function initialChoice<T extends string>(hash: string, key: string | undefined, allowed: readonly T[], fallback: T, prefer?: T): T {
	const linked = allowed.find((a) => a === hash.replace(/^#/, ''));
	if (linked) return linked;
	if (prefer && allowed.includes(prefer)) return prefer;
	return key ? readChoice(key, allowed, fallback) : fallback;
}

export function aboutKeyOf(route: string | null, title: string): string {
	return route ? `about:${route}:${title}` : `about:${title}`;
}

export function forgetChoice(key: string): void {
	try {
		localStorage.removeItem(CHOICE_PREFIX + key);
	} catch {
		return;
	}
}

export function writeChoice(key: string, value: string): void {
	try {
		localStorage.setItem(CHOICE_PREFIX + key, value);
	} catch {
		return;
	}
}

export function readPageSize(list: string): number {
	return pageSizeOf(readText(`page-size:${list}`));
}

export function writePageSize(list: string, size: number): void {
	writeChoice(`page-size:${list}`, String(size));
}
