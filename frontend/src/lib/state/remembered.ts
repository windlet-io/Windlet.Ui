export const CHOICE_PREFIX = 'windlet-choice:';

export function readChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
	try {
		const stored = localStorage.getItem(CHOICE_PREFIX + key);
		return allowed.find((a) => a === stored) ?? fallback;
	} catch {
		return fallback;
	}
}

export function writeChoice(key: string, value: string): void {
	try {
		localStorage.setItem(CHOICE_PREFIX + key, value);
	} catch {
		return;
	}
}
