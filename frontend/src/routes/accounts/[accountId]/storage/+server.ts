import type { RequestHandler } from './$types';
import { sendAccountCommand } from '#lib/server/accountCommands.js';
import { readObjectUrl, readStorage } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => (event.url.searchParams.has('key') ? readObjectUrl(event) : readStorage(event));

export const POST: RequestHandler = (event) => sendAccountCommand(event);
