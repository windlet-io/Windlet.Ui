import type { RequestHandler } from './$types';
import { sendAccountCommand } from '#lib/server/accountCommands.js';
import { readNode } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readNode(event);

export const POST: RequestHandler = (event) => sendAccountCommand(event);
