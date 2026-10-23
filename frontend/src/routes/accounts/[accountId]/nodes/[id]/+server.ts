import type { RequestHandler } from './$types';
import { readNode } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readNode(event);
