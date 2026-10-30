export const CHOICE_PREFIX = 'windlet-choice:';

export function readChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
	try {
		const stored = localStorage.getItem(CHOICE_PREFIX + key);
		return allowed.find((a) => a === stored) ?? fallback;
	} catch {
		return fallback;
	}
}

export function initialChoice<T extends string>(hash: string, key: string | undefined, allowed: readonly T[], fallback: T): T {
	const linked = allowed.find((a) => a === hash.replace(/^#/, ''));
	if (linked) return linked;
	return key ? readChoice(key, allowed, fallback) : fallback;
}

export function linkedTo(hash: string, anchor: string | undefined): boolean {
	return anchor !== undefined && anchor.length > 0 && hash.replace(/^#/, '') === anchor;
}

export function writeChoice(key: string, value: string): void {
	try {
		localStorage.setItem(CHOICE_PREFIX + key, value);
	} catch {
		return;
	}
}
