import type { RequestHandler } from './$types';
import { readOffered, startSignIn } from '#lib/server/directorySignIn.js';

export const GET: RequestHandler = (event) => readOffered(event);

export const POST: RequestHandler = (event) => startSignIn(event);
