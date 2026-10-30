import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHOICE_PREFIX, readChoice, writeChoice } from './remembered';

function storage(items: Record<string, string> = {}): Storage {
	return {
		getItem: (k: string) => items[k] ?? null,
		setItem: (k: string, v: string) => void (items[k] = v),
		removeItem: (k: string) => void delete items[k],
		clear: () => undefined,
		key: () => null,
		length: 0
	};
}

afterEach(() => vi.unstubAllGlobals());

describe('a choice the browser remembers', () => {
	it('reads back what was chosen, and the default when nothing was', () => {
		vi.stubGlobal('localStorage', storage());
		expect(readChoice('menu-view', ['bins', 'table'] as const, 'bins')).toBe('bins');
		writeChoice('menu-view', 'table');
		expect(readChoice('menu-view', ['bins', 'table'] as const, 'bins')).toBe('table');
	});

	it('takes the default over a stored value it does not know', () => {
		vi.stubGlobal('localStorage', storage({ [CHOICE_PREFIX + 'orders']: 'archived' }));
		expect(readChoice('orders', ['live', 'ended'] as const, 'live')).toBe('live');
	});

	it('goes with the default when the browser keeps nothing', () => {
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			}
		});
		expect(readChoice('orders', ['live', 'ended'] as const, 'live')).toBe('live');
		expect(() => writeChoice('orders', 'ended')).not.toThrow();
	});
});
