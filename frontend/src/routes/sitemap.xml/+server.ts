import type { RequestHandler } from './$types';
import { sitemapXml } from '#lib/landing.js';
import { getSiteUrl } from '#lib/server/utils.js';

export const GET: RequestHandler = () =>
	new Response(sitemapXml(getSiteUrl()), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
