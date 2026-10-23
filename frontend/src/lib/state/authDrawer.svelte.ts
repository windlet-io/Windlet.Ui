export type AuthMode = 'login' | 'registration';

class AuthDrawerState {
	open = $state(false);
	mode = $state<AuthMode>('login');
	returnTo = $state('');
}

export const authDrawer = new AuthDrawerState();

export function openAuthDrawer(mode: AuthMode = 'login', returnTo = ''): void {
	authDrawer.mode = mode;
	authDrawer.returnTo = returnTo;
	authDrawer.open = true;
}

export function closeAuthDrawer(): void {
	authDrawer.open = false;
}
