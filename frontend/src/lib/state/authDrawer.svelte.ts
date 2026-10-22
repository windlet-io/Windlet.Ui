export type AuthMode = 'login' | 'registration';

class AuthDrawerState {
	open = $state(false);
	mode = $state<AuthMode>('login');
}

export const authDrawer = new AuthDrawerState();

export function openAuthDrawer(mode: AuthMode = 'login'): void {
	authDrawer.mode = mode;
	authDrawer.open = true;
}

export function closeAuthDrawer(): void {
	authDrawer.open = false;
}
