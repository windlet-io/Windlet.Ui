import type { RequestHandler } from './$types';
import { sendAccountCommand } from '#lib/server/accountCommands.js';
import { readOverview } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readOverview(event);

export const POST: RequestHandler = (event) => sendAccountCommand(event);
