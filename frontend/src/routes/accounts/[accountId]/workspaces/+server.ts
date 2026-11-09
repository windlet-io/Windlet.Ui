import type { RequestHandler } from './$types';
import { readWorkspaces, sendWorkspaceAction } from '#lib/server/workspaces.js';

export const GET: RequestHandler = (event) => readWorkspaces(event);

export const POST: RequestHandler = (event) => sendWorkspaceAction(event, ['create', 'accept', 'decline']);
