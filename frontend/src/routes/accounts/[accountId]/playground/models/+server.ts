import type { RequestHandler } from './$types';
import { readModels } from '#lib/server/models.js';

export const GET: RequestHandler = (event) => readModels(event);
