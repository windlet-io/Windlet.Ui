import type { PageServerLoad } from './$types';
import { publicMenuUrls, readMenu } from '#lib/server/proxy.js';
import { getBestEndpoint, getPublicOrigin, getSiteUrl } from '#lib/server/utils.js';

export const load: PageServerLoad = async ({ fetch }) => {
	const bestEndpoint = getBestEndpoint();
	const [{ menu, unavailable }, menuLive] = await Promise.all([readMenu(fetch), publicMenuUrls(fetch, getPublicOrigin())]);
	return { siteUrl: getSiteUrl(), bestEndpoint, menu, menuUnavailable: unavailable, menuLive };
};
