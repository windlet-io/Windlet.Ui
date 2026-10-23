import type { RequestHandler } from './$types';
import { readWorkloads } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readWorkloads(event);
