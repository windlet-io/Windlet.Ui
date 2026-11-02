import type { RequestHandler } from './$types';
import { readCash } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readCash(event);
