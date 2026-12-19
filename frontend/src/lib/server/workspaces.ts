import type { RequestEvent } from '@sveltejs/kit';
import type { AccountSettings, WorkspaceList, WorkspacePeople, WorkspacePeopleRead, WorkspaceRole } from '#lib/apiTypes.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { DIRECTORY_ADMITS, isAdmits } from '#lib/directory.js';
import { FetchError } from './fetchTyped';
import { ACCOUNT_BOUND, apiErrorText, proxyQueries, refuseAccount, routeAccount } from './proxy';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { isMockMode, json } from './utils';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WHICH_INVITATION = 'Which invitation?';
const WHOM = 'Whom?';

type Body = Record<string, unknown>;
type Fields = Record<string, unknown> | string;

const invitation = (b: Body): Fields => (typeof b.invitationId === 'string' && UUID.test(b.invitationId) ? { InvitationId: b.invitationId } : WHICH_INVITATION);
const member = (b: Body): Fields => (typeof b.memberId === 'string' && b.memberId ? { MemberId: b.memberId } : WHOM);

const COMMANDS: Record<string, { type: string; schema: string; fields: (body: Body) => Fields }> = {
	create: { type: 'CreateWorkspace', schema: 'create-workspace', fields: (b) => (typeof b.name === 'string' && b.name.trim() ? { Name: b.name.trim().slice(0, 80) } : 'Give the workspace a name.') },
	accept: { type: 'AcceptInvitation', schema: 'accept-invitation', fields: invitation },
	decline: { type: 'DeclineInvitation', schema: 'decline-invitation', fields: invitation },
	invite: { type: 'InviteMember', schema: 'invite-member', fields: (b) => (typeof b.email === 'string' && b.email.trim() ? { Email: b.email.trim().slice(0, 256) } : 'Type the email address of the person to invite.') },
	cancel: { type: 'CancelInvitation', schema: 'cancel-invitation', fields: invitation },
	remove: { type: 'RemoveMember', schema: 'remove-member', fields: member },
	handover: { type: 'HandOverWorkspace', schema: 'hand-over-workspace', fields: (b) => (typeof b.memberId === 'string' && b.memberId ? { NewOwnerId: b.memberId } : 'To whom?') },
	role: {
		type: 'SetMemberRole',
		schema: 'set-member-role',
		fields: (b) => {
			if (typeof b.memberId !== 'string' || !b.memberId) return WHOM;
			return b.roleId === 'admin' || b.roleId === 'member' ? { MemberId: b.memberId, RoleId: b.roleId } : 'The role is admin or member.';
		}
	},
	admits: { type: 'SetSetting', schema: 'set-setting', fields: (b) => (isAdmits(b.admits) ? { Name: DIRECTORY_ADMITS, Value: b.admits } : 'Choose who the company sign-in lets in.') },
	disconnect: { type: 'DisconnectDirectory', schema: 'disconnect-directory', fields: () => ({}) },
	leave: { type: 'LeaveWorkspace', schema: 'leave-workspace', fields: () => ({}) },
	close: { type: 'CloseWorkspace', schema: 'close-workspace', fields: () => ({ Reason: 'Closed by its owner on its pages' }) }
};

export function readWorkspaces(event: RequestEvent): Promise<Response> {
	return proxyQueries<WorkspaceList>(event, {
		read: async (run) => {
			const [mine, waiting] = await Promise.all([run<Pick<WorkspaceList, 'workspaces'>>('list-workspaces'), run<Pick<WorkspaceList, 'invitations'>>('list-invitations')]);
			return { workspaces: mine.workspaces, invitations: waiting.invitations };
		},
		mock: () => ({ workspaces: [], invitations: [] }),
		anonymous: ACCOUNT_BOUND
	});
}

export function readPeople(event: RequestEvent): Promise<Response> {
	return proxyQueries<WorkspacePeopleRead>(event, {
		read: async (run) => {
			const [people, account, settings] = await Promise.all([
				run<WorkspacePeople>('list-workspace-members'),
				run<{ role?: WorkspaceRole }>('get-account'),
				run<AccountSettings>('get-settings').catch(() => null)
			]);
			const admits = settings?.settings.find((s) => s.name === DIRECTORY_ADMITS)?.value;
			return { ...people, standing: account.role ?? null, admits: isAdmits(admits) ? admits : null };
		},
		mock: () => null,
		anonymous: ACCOUNT_BOUND
	});
}

export async function sendWorkspaceAction(event: RequestEvent, allowed: string[]): Promise<Response> {
	const refused = refuseAccount(event);
	if (refused) return refused;
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	if (isMockMode()) return json({ error: 'Workspaces need the real platform: mock mode has no other people.' }, 400);
	let body: Body;
	try {
		body = (await event.request.json()) as Body;
	} catch {
		return json({ error: 'The request is not a command of this page.' }, 400);
	}
	const action = typeof body?.action === 'string' ? body.action : '';
	const command = allowed.includes(action) ? COMMANDS[action] : undefined;
	if (!command) return json({ error: 'The request is not a command of this page.' }, 400);
	const fields = command.fields(body);
	if (typeof fields === 'string') return json({ error: fields }, 400);
	try {
		const accepted = (await sendCloudEventCommand(
			event,
			createCloudEvent({ source: 'windlet-ui', type: command.type, dataschema: `${command.schema}/1.0`, payload: { TenantId: routeAccount(event), ...fields } })
		)) as { id?: string; correlationId?: string } | null;
		return json({ id: accepted?.id ?? null, correlationId: accepted?.correlationId ?? null }, 201);
	} catch (err) {
		if (err instanceof FetchError && (err.status === 400 || err.status === 403)) {
			const words = apiErrorText(err);
			return json({ error: words ?? (err.status === 403 ? 'You are not in this workspace any more.' : 'The Windlet API refused this request.') }, err.status);
		}
		console.error(`[proxy] ${event.url.pathname} ${action}: ${err instanceof Error ? err.message : 'the command failed'}`);
		return json({ error: 'That could not be done right now. Try again in a moment.' }, 502);
	}
}
