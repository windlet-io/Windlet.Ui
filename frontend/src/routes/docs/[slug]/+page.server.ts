import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { guideOf } from '#lib/docs.js';
import { getBestEndpoint, getSiteUrl } from '#lib/server/utils.js';

export const load: PageServerLoad = ({ params }) => {
	const guide = guideOf(params.slug, getBestEndpoint());
	if (!guide) error(404, 'No such guide');
	return { siteUrl: getSiteUrl(), guide };
};
