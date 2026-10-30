import { afterEach, describe, expect, it, vi } from 'vitest';
import { initMenuView, menuView, setMenuView } from './menuView.svelte';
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
	menuView.current = 'bins';
});

describe('the menu view', () => {
	it('opens on the bins, and on the table once the person chose it, on every page that shows the menu', () => {
		const items: Record<string, string> = {};
		vi.stubGlobal('localStorage', storage(items));
		initMenuView();
		expect(menuView.current).toBe('bins');
		setMenuView('table');
		expect(items[CHOICE_PREFIX + 'menu-view']).toBe('table');
		menuView.current = 'bins';
		initMenuView();
		expect(menuView.current).toBe('table');
	});

	it('opens on the bins over a stored value it does not know', () => {
		vi.stubGlobal('localStorage', storage({ [CHOICE_PREFIX + 'menu-view']: 'cards' }));
		initMenuView();
		expect(menuView.current).toBe('bins');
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
		expect(menuView.current).toBe('bins');
		setMenuView('table');
		expect(menuView.current).toBe('table');
	});
});
