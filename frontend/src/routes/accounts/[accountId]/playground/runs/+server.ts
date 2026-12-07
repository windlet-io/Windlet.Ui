import type { RequestHandler } from './$types';
import { readTrainingRuns } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readTrainingRuns(event);
