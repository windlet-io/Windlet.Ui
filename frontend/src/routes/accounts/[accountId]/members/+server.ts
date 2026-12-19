import type { RequestHandler } from './$types';
import { readPeople, sendWorkspaceAction } from '#lib/server/workspaces.js';

export const GET: RequestHandler = (event) => readPeople(event);

export const POST: RequestHandler = (event) => sendWorkspaceAction(event, ['invite', 'cancel', 'remove', 'handover', 'role', 'admits', 'disconnect', 'leave', 'close']);
