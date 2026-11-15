import type { RequestHandler } from './$types';
import { chatWithModel } from '#lib/server/models.js';

export const POST: RequestHandler = (event) => chatWithModel(event);
