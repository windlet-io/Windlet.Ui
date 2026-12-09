import type { RequestHandler } from './$types';
import { readOrderResults } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readOrderResults(event);
