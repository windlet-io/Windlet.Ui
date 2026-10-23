import { describe, expect, it } from 'vitest';
import { authDrawer, closeAuthDrawer, openAuthDrawer } from './authDrawer.svelte';

describe('the auth drawer', () => {
	it('carries the page a sign-in returns to, and forgets it when opened without one', () => {
		openAuthDrawer('registration', '/activate?code=XKCD-7946');
		expect(authDrawer).toMatchObject({ open: true, mode: 'registration', returnTo: '/activate?code=XKCD-7946' });
		closeAuthDrawer();
		openAuthDrawer('login');
		expect(authDrawer).toMatchObject({ open: true, mode: 'login', returnTo: '' });
	});
});
