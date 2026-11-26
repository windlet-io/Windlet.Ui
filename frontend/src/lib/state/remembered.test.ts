import { afterEach, describe, expect, it, vi } from 'vitest';
import { aboutKeyOf, CHOICE_PREFIX, initialChoice, readChoice, readText, writeChoice } from './remembered';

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

	it("takes a link's #hash over the remembered choice, and the remembered one over the default", () => {
		vi.stubGlobal('localStorage', storage({ [CHOICE_PREFIX + 'orders-view']: 'ended' }));
		const views = ['live', 'ended'] as const;
		expect(initialChoice('#live', 'orders-view', views, 'live')).toBe('live');
		expect(initialChoice('', 'orders-view', views, 'live')).toBe('ended');
		expect(initialChoice('#unknown', 'orders-view', views, 'live')).toBe('ended');
		expect(initialChoice('', undefined, views, 'live')).toBe('live');
	});

	it('opens on the view a card prefers over the remembered one, unless the link names one', () => {
		vi.stubGlobal('localStorage', storage({ [CHOICE_PREFIX + 'orders-view']: 'ended' }));
		const views: readonly string[] = ['live', 'ended'];
		expect(initialChoice('', 'orders-view', views, 'live', 'live')).toBe('live');
		expect(initialChoice('#ended', 'orders-view', views, 'live', 'live')).toBe('ended');
		expect(initialChoice('', 'orders-view', views, 'live', undefined)).toBe('ended');
		expect(initialChoice('', 'orders-view', views, 'live', 'gone')).toBe('ended');
	});
});

describe("where a card's (i) is remembered", () => {
	it('is its page and its title, so two pages with a card of one title keep their own', () => {
		expect(aboutKeyOf('/accounts/[accountId]/account', 'Settings')).not.toBe(aboutKeyOf('/accounts/[accountId]/host/nodes/[id]', 'Settings'));
		expect(aboutKeyOf('/accounts/[accountId]/account', 'Settings')).toBe(aboutKeyOf('/accounts/[accountId]/account', 'Settings'));
		expect(aboutKeyOf(null, 'Settings')).toBe('about:Settings');
	});
});

describe('a remembered text', () => {
	it('comes back as written, and is nothing when storage is not there', () => {
		vi.stubGlobal('localStorage', storage());
		expect(readText('support-read:a')).toBeNull();
		writeChoice('support-read:a', '2026-11-02T10:00:00Z');
		expect(readText('support-read:a')).toBe('2026-11-02T10:00:00Z');

		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('blocked');
			}
		});
		expect(readText('support-read:a')).toBeNull();
	});
});
