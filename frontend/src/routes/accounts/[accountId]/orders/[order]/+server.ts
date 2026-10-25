import type { RequestHandler } from './$types';
import { readJob } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readJob(event);
