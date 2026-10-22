import type { PageServerLoad } from './$types';
import { getBestEndpoint, getSiteUrl } from '$lib/server/utils';

export const load: PageServerLoad = () => ({
	siteUrl: getSiteUrl(),
	bestEndpoint: getBestEndpoint()
});
