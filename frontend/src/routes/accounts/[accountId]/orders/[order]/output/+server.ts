import type { RequestHandler } from './$types';
import { readJobOutput } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readJobOutput(event);
