import type { RequestHandler } from './$types';
import { sendAccountCommand } from '#lib/server/accountCommands.js';
import { readModels } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readModels(event);

export const POST: RequestHandler = (event) => sendAccountCommand(event);
