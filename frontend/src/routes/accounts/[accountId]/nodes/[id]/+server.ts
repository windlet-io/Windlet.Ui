import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { movedToHost } from '#lib/navItems.js';

export const GET: RequestHandler = ({ url }) => redirect(308, movedToHost(url.pathname) ?? '/');
