import type { RequestHandler } from './$types';
import { readNodes } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readNodes(event);
