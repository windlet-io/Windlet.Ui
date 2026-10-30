import { readChoice, writeChoice } from './remembered';

export const MENU_VIEWS = ['bins', 'table'] as const;

export type MenuView = (typeof MENU_VIEWS)[number];

const KEY = 'menu-view';

class MenuViewState {
	current = $state<MenuView>('bins');
}

export const menuView = new MenuViewState();

export function initMenuView(): void {
	menuView.current = readChoice(KEY, MENU_VIEWS, 'bins');
}

export function setMenuView(next: MenuView): void {
	menuView.current = next;
	writeChoice(KEY, next);
}
