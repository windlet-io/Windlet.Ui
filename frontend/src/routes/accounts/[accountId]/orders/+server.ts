import type { RequestHandler } from './$types';
import { readOrders } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readOrders(event);
