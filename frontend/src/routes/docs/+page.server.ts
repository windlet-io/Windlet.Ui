import type { PageServerLoad } from './$types';
import { getSiteUrl } from '#lib/server/utils.js';

export const load: PageServerLoad = () => ({ siteUrl: getSiteUrl() });
