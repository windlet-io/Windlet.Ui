import { getBestEndpoint } from '#lib/server/utils.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ bestEndpoint: getBestEndpoint() });
