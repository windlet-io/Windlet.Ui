import type { RequestHandler } from './$types';
import { readBill } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readBill(event);
