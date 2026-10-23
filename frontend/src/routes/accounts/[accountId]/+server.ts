import type { RequestHandler } from './$types';
import { readOverview } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readOverview(event);
