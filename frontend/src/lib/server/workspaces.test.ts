import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetSurfaces } from './surface';
import { answer, asFetch, servingApi } from './testApi';
import { readPeople, readWorkspaces, sendWorkspaceAction } from './workspaces';

const env = vi.hoisted(() => ({ MOCK_MODE: '', WINDLET_API_URL: '', SITE_URL: '' }));

vi.mock('$app/env/private', () => ({
	get MOCK_MODE() {
		return env.MOCK_MODE;
	},
	get WINDLET_API_URL() {
		return env.WINDLET_API_URL;
	},
	get SITE_URL() {
		return env.SITE_URL;
	},
	BEST_ENDPOINT: '',
	HANKO_API_URL: ''
}));

const ME = '00000000-0000-4000-8000-000000000001';
const SPACE = '00000000-0000-4000-8000-000000000002';
const INVITATION = '00000000-0000-4000-8000-000000000003';
const API = 'http://localhost:5180';
const commandsOf = (account: string) => `${API}/api/best/tenants/${account}/commands`;
const MEMBERS_ACTIONS = ['invite', 'cancel', 'remove', 'handover', 'role', 'admits', 'disconnect', 'leave', 'close'];

function postFor(fetchFn: typeof fetch, account: string, body: unknown, isAuthenticated = true): RequestEvent {
	const url = new URL(`https://windlet.example/accounts/${account}/members`);
	return {
		params: { accountId: account },
		locals: { isAuthenticated, accountId: ME, userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) })
	} as unknown as RequestEvent;
}

const sent = (fetchFn: ReturnType<typeof servingApi>, account: string) =>
	fetchFn.mock.calls.filter(([url]) => url === commandsOf(account)).map(([, init]) => JSON.parse((init as RequestInit).body as string) as { type: string; dataschema: string; data: Record<string, unknown> });

afterEach(() => {
	forgetSurfaces();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

describe('sendWorkspaceAction', () => {
	it.each([
		['invite', { email: ' maria@example.com ' }, 'InviteMember', 'invite-member/1.0', { Email: 'maria@example.com' }],
		['cancel', { invitationId: INVITATION }, 'CancelInvitation', 'cancel-invitation/1.0', { InvitationId: INVITATION }],
		['remove', { memberId: 'person-2' }, 'RemoveMember', 'remove-member/1.0', { MemberId: 'person-2' }],
		['handover', { memberId: 'person-2' }, 'HandOverWorkspace', 'hand-over-workspace/1.0', { NewOwnerId: 'person-2' }],
		['role', { memberId: 'person-2', roleId: 'admin' }, 'SetMemberRole', 'set-member-role/1.0', { MemberId: 'person-2', RoleId: 'admin' }],
		['admits', { admits: 'invited' }, 'SetSetting', 'set-setting/1.0', { Name: 'directory.admits', Value: 'invited' }],
		['disconnect', {}, 'DisconnectDirectory', 'disconnect-directory/1.0', {}],
		['leave', {}, 'LeaveWorkspace', 'leave-workspace/1.0', {}]
	])('sends %s to the workspace the page is on', async (action, fields, type, dataschema, data) => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, SPACE, { [commandsOf(SPACE)]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		const res = await sendWorkspaceAction(postFor(asFetch(fetchFn), SPACE, { action, ...fields }), MEMBERS_ACTIONS);
		expect(res.status).toBe(201);
		const command = sent(fetchFn, SPACE)[0]!;
		expect(command.type).toBe(type);
		expect(command.dataschema).toBe(dataschema);
		expect(command.data).toEqual({ TenantId: SPACE, ...data });
	});

	it('answers the id the platform gave a new workspace', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [commandsOf(ME)]: () => answer(201, { id: SPACE, correlationId: SPACE }) });
		const res = await sendWorkspaceAction(postFor(asFetch(fetchFn), ME, { action: 'create', name: '  Acme  ' }), ['create']);
		expect(await res.json()).toEqual({ id: SPACE, correlationId: SPACE });
		expect(sent(fetchFn, ME)[0]!.data).toEqual({ TenantId: ME, Name: 'Acme' });
	});

	it('sends nothing for a command this page does not hold, or a field it refuses', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, SPACE);
		const refused: unknown[] = [
			{ action: 'create', name: 'Acme' },
			{ action: 'close-all' },
			{ action: 'invite', email: '   ' },
			{ action: 'cancel', invitationId: 'not an id' },
			{ action: 'remove' },
			{ action: 'role', memberId: 'person-2', roleId: 'owner' },
			{ action: 'role', roleId: 'admin' },
			'not json'
		];
		for (const body of refused) expect((await sendWorkspaceAction(postFor(asFetch(fetchFn), SPACE, body), MEMBERS_ACTIONS)).status).toBe(400);
		expect((await sendWorkspaceAction(postFor(asFetch(fetchFn), SPACE, { action: 'leave' }, false), MEMBERS_ACTIONS)).status).toBe(401);
		expect((await sendWorkspaceAction(postFor(asFetch(fetchFn), 'not an id', { action: 'leave' }), MEMBERS_ACTIONS)).status).toBe(404);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("relays the API's reason when it refuses, and hides a failure", async () => {
		env.WINDLET_API_URL = API;
		const refusing = servingApi(API, SPACE, { [commandsOf(SPACE)]: () => answer(403, { error: { message: 'Only the owner sets a role.' } }) });
		const res = await sendWorkspaceAction(postFor(asFetch(refusing), SPACE, { action: 'role', memberId: 'person-2', roleId: 'admin' }), MEMBERS_ACTIONS);
		expect(res.status).toBe(403);
		expect(await res.json()).toEqual({ error: 'Only the owner sets a role.' });

		vi.spyOn(console, 'error').mockImplementation(() => {});
		const failing = servingApi(API, SPACE, { [commandsOf(SPACE)]: () => answer(500, { error: 'store down at 10.0.0.4' }) });
		const failed = await sendWorkspaceAction(postFor(asFetch(failing), SPACE, { action: 'leave' }), MEMBERS_ACTIONS);
		expect(failed.status).toBe(502);
		expect(JSON.stringify(await failed.json())).not.toContain('10.0.0.4');
	});

	it('says mock mode has no other people', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = servingApi(API, ME);
		const res = await sendWorkspaceAction(postFor(asFetch(fetchFn), ME, { action: 'create', name: 'Acme' }), ['create']);
		expect(res.status).toBe(400);
		expect(fetchFn).not.toHaveBeenCalled();
	});
});

describe('who the company sign-in lets in', () => {
	const query = (name: string) => `${API}/api/best/tenants/${SPACE}/queries/${name}`;
	const people = (settings: () => Response) =>
		servingApi(API, SPACE, {
			[query('list-workspace-members')]: () => answer(200, { workspace_id: SPACE, name: 'Acme', members: [], invitations: [] }),
			[query('get-account')]: () => answer(200, { role: 'owner' }),
			[query('get-settings')]: settings
		});

	it('is read beside the people, and left out when it cannot be read', async () => {
		env.WINDLET_API_URL = API;
		const read = async (settings: () => Response) => (await (await readPeople(postFor(asFetch(people(settings)), SPACE, {}))).json()) as { admits: unknown; standing: unknown };
		expect(await read(() => answer(200, { settings: [{ name: 'directory.admits', value: 'invited' }] }))).toMatchObject({ admits: 'invited', standing: 'owner' });
		expect(await read(() => answer(200, { settings: [] }))).toMatchObject({ admits: null, standing: 'owner' });
		expect(await read(() => answer(503, {}))).toMatchObject({ admits: null, standing: 'owner' });
	});

	it('is one of the two, or nothing is sent', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, SPACE);
		expect((await sendWorkspaceAction(postFor(asFetch(fetchFn), SPACE, { action: 'admits', admits: 'nobody' }), MEMBERS_ACTIONS)).status).toBe(400);
		expect(sent(fetchFn, SPACE)).toEqual([]);
	});
});

describe('reading workspaces in mock mode', () => {
	it('shows none, and no people', async () => {
		env.MOCK_MODE = 'true';
		const event = postFor(asFetch(servingApi(API, ME)), ME, {});
		expect(await (await readWorkspaces(event)).json()).toEqual({ workspaces: [], invitations: [] });
		expect((await readPeople(event)).status).toBe(404);
	});
});
