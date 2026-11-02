import type { RequestHandler } from './$types';
import { forwardConsoleTurn } from '#lib/server/consoleTurn.js';

export const POST: RequestHandler = (event) => forwardConsoleTurn(event);
