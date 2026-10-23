import type { RequestHandler } from './$types';
import { readAccount } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readAccount(event);
