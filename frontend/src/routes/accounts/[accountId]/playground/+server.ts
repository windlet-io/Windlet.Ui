import type { RequestHandler } from './$types';
import { sendAccountCommand } from '#lib/server/accountCommands.js';
import { readPlayground } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readPlayground(event);

export const POST: RequestHandler = (event) => sendAccountCommand(event);
