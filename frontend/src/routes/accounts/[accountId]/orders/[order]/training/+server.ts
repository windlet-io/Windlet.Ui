import type { RequestHandler } from './$types';
import { readJobTraining } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readJobTraining(event);
