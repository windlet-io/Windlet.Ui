import type { PageServerLoad } from './$types';
import { publicMenuStream, readMenu } from '#lib/server/proxy.js';
import { getBestEndpoint, getSiteUrl } from '#lib/server/utils.js';

export const load: PageServerLoad = async ({ fetch, depends }) => {
	depends('windlet:public-menu');
	const bestEndpoint = getBestEndpoint();
	const [{ menu, unavailable }, menuStream] = await Promise.all([readMenu(fetch), publicMenuStream(fetch, bestEndpoint)]);
	return { siteUrl: getSiteUrl(), bestEndpoint, menu, menuUnavailable: unavailable, menuStream };
};
