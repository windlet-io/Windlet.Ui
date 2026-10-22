import type { PageServerLoad } from './$types';
import { readMenu } from '#lib/server/proxy.js';
import { getBestEndpoint, getSiteUrl } from '#lib/server/utils.js';

export const load: PageServerLoad = async ({ fetch }) => ({
	siteUrl: getSiteUrl(),
	bestEndpoint: getBestEndpoint(),
	menu: await readMenu(fetch)
});
