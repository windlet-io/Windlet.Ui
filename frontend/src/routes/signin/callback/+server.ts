import type { RequestHandler } from './$types';
import { finishSignIn } from '#lib/server/directorySignIn.js';

export const GET: RequestHandler = (event) => finishSignIn(event);
