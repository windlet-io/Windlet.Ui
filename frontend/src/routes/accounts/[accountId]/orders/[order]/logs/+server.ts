import type { RequestHandler } from './$types';
import { readJobLogs } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readJobLogs(event);
