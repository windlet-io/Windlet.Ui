import type { RequestHandler } from './$types';
import { sendAccountCommand } from '#lib/server/accountCommands.js';
import { readSupport } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readSupport(event);

export const POST: RequestHandler = (event) => sendAccountCommand(event);
