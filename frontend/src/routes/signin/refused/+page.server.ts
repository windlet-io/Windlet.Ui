import type { PageServerLoad } from './$types';
import { NOT_FINISHED, REFUSED_COOKIE } from '#lib/server/directorySignIn.js';

export const load: PageServerLoad = ({ cookies }) => ({ words: cookies.get(REFUSED_COOKIE) || NOT_FINISHED });
