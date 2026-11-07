import type { PageServerLoad } from './$types';
import { publicMenuStream, readMenu } from '#lib/server/proxy.js';
import { getBestEndpoint, getSiteUrl } from '#lib/server/utils.js';

export const load: PageServerLoad = async ({ fetch }) => {
	const [{ menu, unavailable }, stream] = await Promise.all([readMenu(fetch), publicMenuStream(fetch)]);
	const bestEndpoint = getBestEndpoint();
	return { siteUrl: getSiteUrl(), bestEndpoint, menu, menuUnavailable: unavailable, menuStream: stream ? new URL(stream, `${bestEndpoint}/`).href : null };
};
