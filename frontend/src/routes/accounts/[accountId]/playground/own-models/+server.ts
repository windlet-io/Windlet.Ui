import type { RequestHandler } from './$types';
import { readOwnModels } from '#lib/server/models.js';

export const GET: RequestHandler = (event) => readOwnModels(event);
