import type { PageServerLoad } from './$types';
import { readMenu } from '#lib/server/proxy.js';
import { getBestEndpoint, getSiteUrl } from '#lib/server/utils.js';

export const load: PageServerLoad = async ({ fetch }) => {
	const { menu, unavailable } = await readMenu(fetch);
	return { siteUrl: getSiteUrl(), bestEndpoint: getBestEndpoint(), menu, menuUnavailable: unavailable };
};
