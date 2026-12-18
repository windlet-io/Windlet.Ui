import type { RequestHandler } from './$types';
import { DIRECTORY_COOKIE } from '#lib/server/session.js';
import { isMockMode, json } from '#lib/server/utils.js';

export const GET: RequestHandler = ({ locals }) => {
	const mockMode = isMockMode();
	if (!locals.isAuthenticated) return json({ isAuthenticated: false, mockMode });
	return json({ isAuthenticated: true, accountId: locals.accountId, userEmail: locals.userEmail, signedInWith: locals.signedInWith, mockMode });
};

export const DELETE: RequestHandler = ({ cookies }) => {
	cookies.delete(DIRECTORY_COOKIE, { path: '/' });
	return json({ isAuthenticated: false });
};
