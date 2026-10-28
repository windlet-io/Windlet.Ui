import type { RequestHandler } from './$types';
import { sendAccountCommand } from '#lib/server/accountCommands.js';
import { readAccount } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readAccount(event);

export const POST: RequestHandler = (event) => sendAccountCommand(event);
