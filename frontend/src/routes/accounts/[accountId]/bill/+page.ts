import { redirect } from '@sveltejs/kit';
import { accountHref } from '#lib/navItems.js';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => {
	redirect(307, accountHref(params.accountId));
};
