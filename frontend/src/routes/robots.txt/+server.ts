import type { RequestHandler } from './$types';
import { robotsTxt } from '#lib/landing.js';
import { getSiteUrl } from '#lib/server/utils.js';

export const GET: RequestHandler = () =>
	new Response(robotsTxt(getSiteUrl()), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
