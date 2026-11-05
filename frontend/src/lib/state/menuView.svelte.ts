import { readChoice, writeChoice } from './remembered';

export const MENU_VIEWS = ['catalogue', 'bins', 'table'] as const;

export type MenuView = (typeof MENU_VIEWS)[number];

const KEY = 'menu-view';

class MenuViewState {
	current = $state<MenuView>('catalogue');
}

export const menuView = new MenuViewState();

export function initMenuView(): void {
	menuView.current = readChoice(KEY, MENU_VIEWS, 'catalogue');
}

export function setMenuView(next: MenuView): void {
	menuView.current = next;
	writeChoice(KEY, next);
}

export function shownView(current: MenuView, has: { catalogue: boolean; bins: boolean }): MenuView {
	const views = viewsOf(has);
	return views.includes(current) ? current : views[0]!;
}

export function viewsOf(has: { catalogue: boolean; bins: boolean }): MenuView[] {
	return MENU_VIEWS.filter((v) => v === 'table' || has[v]);
}
