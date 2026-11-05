import { afterEach, describe, expect, it, vi } from 'vitest';
import { initMenuView, menuView, setMenuView, shownView, viewsOf } from './menuView.svelte';
import { CHOICE_PREFIX } from './remembered';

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

afterEach(() => {
	vi.unstubAllGlobals();
	menuView.current = 'catalogue';
});

describe('the menu view', () => {
	it('opens on the catalogue, and on the table once the person chose it, on every page that shows the menu', () => {
		const items: Record<string, string> = {};
		vi.stubGlobal('localStorage', storage(items));
		initMenuView();
		expect(menuView.current).toBe('catalogue');
		setMenuView('table');
		expect(items[CHOICE_PREFIX + 'menu-view']).toBe('table');
		menuView.current = 'catalogue';
		initMenuView();
		expect(menuView.current).toBe('table');
	});

	it('opens on the catalogue over a stored value it does not know', () => {
		vi.stubGlobal('localStorage', storage({ [CHOICE_PREFIX + 'menu-view']: 'cards' }));
		initMenuView();
		expect(menuView.current).toBe('catalogue');
	});

	it('shows the view chosen when the menu has it, else the first it has: the catalogue only with offers, the bins only with room', () => {
		expect(viewsOf({ catalogue: true, bins: true })).toEqual(['catalogue', 'bins', 'table']);
		expect(viewsOf({ catalogue: false, bins: false })).toEqual(['table']);
		expect(shownView('bins', { catalogue: true, bins: true })).toBe('bins');
		expect(shownView('catalogue', { catalogue: false, bins: true })).toBe('bins');
		expect(shownView('catalogue', { catalogue: false, bins: false })).toBe('table');
		expect(shownView('bins', { catalogue: true, bins: false })).toBe('catalogue');
	});

	it('still switches when the browser keeps nothing', () => {
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			}
		});
		initMenuView();
		expect(menuView.current).toBe('catalogue');
		setMenuView('table');
		expect(menuView.current).toBe('table');
	});
});
