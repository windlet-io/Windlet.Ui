import type { RequestEvent } from '@sveltejs/kit';
import type { CommandAccepted } from '#lib/apiTypes.js';
import { isNodeName } from '#lib/ids.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { FetchError } from './fetchTyped';
import { mockMintKey, mockRegisterNode, mockRevokeKey, mockRevokeNodeKey, mockSetSetting } from './mockData';
import { refusalOf, refuseAccount } from './proxy';
import { sanitiseText, UnencodableInputError } from './sanitise';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { SurfaceError } from './surface';
import { withPublicOrigin } from './publicOrigin';
import { getApiOrigin, getBestEndpoint, getPublicOrigin, isMockMode, json } from './utils';

const LABEL_MAX = 80;
const VALUE_MAX = 256;
const SETTING_NAME = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/;
const NOT_A_COMMAND = 'The request is not a command of the account page.';
const NOT_A_NODE_NAME = 'A node name is one word of lowercase letters, digits and hyphens, such as lab-a.';
const NO_KEY = 'The Windlet API answered without the key. Try again.';

const COMMANDS = {
	'mint-key': { type: 'GenerateApiKey', dataschema: 'generate-api-key/1.0' },
	'revoke-key': { type: 'RevokeApiKey', dataschema: 'revoke-api-key/1.0' },
	'register-node': { type: 'RegisterNode', dataschema: 'register-node/1.0' },
	'revoke-node-key': { type: 'RevokeNodeKey', dataschema: 'revoke-node-key/1.0' },
	'set-setting': { type: 'SetSetting', dataschema: 'set-setting/1.0' }
} as const;

export type AccountAction = keyof typeof COMMANDS;

type Command =
	| { action: 'mint-key'; label: string }
	| { action: 'revoke-key' }
	| { action: 'register-node' | 'revoke-node-key'; node: string }
	| { action: 'set-setting'; name: string; value: string };

function isAction(value: unknown): value is AccountAction {
	return typeof value === 'string' && Object.hasOwn(COMMANDS, value);
}

function commandOf(body: unknown): Command | string {
	if (!body || typeof body !== 'object' || Array.isArray(body)) return NOT_A_COMMAND;
	const { action, label, node, name, value } = body as Record<string, unknown>;
	if (!isAction(action)) return 'action is mint-key, revoke-key, register-node, revoke-node-key or set-setting.';
	if (action === 'revoke-key') return { action };
	if (action === 'set-setting') {
		if (typeof name !== 'string' || name.length > 64 || !SETTING_NAME.test(name)) return 'name is a setting the account page lists, such as node.upgrades.';
		if (typeof value !== 'string' || value.length > VALUE_MAX) return 'value is one of the values the account page lists for the setting.';
		try {
			const clean = sanitiseText(value, VALUE_MAX);
			return clean ? { action, name, value: clean } : 'value is one of the values the account page lists for the setting.';
		} catch (err) {
			if (err instanceof UnencodableInputError) return err.message;
			throw err;
		}
	}
	if (action === 'mint-key') {
		if (label !== undefined && label !== null && typeof label !== 'string') return 'label is text.';
		try {
			return { action, label: sanitiseText(label, LABEL_MAX) };
		} catch (err) {
			if (err instanceof UnencodableInputError) return err.message;
			throw err;
		}
	}
	if (!isNodeName(node)) return NOT_A_NODE_NAME;
	return { action, node };
}

function payloadOf(command: Command, accountId: string, correlationId: string): Record<string, unknown> {
	switch (command.action) {
		case 'mint-key':
			return command.label ? { TenantId: accountId, Label: command.label } : { TenantId: accountId };
		case 'revoke-key':
			return { TenantId: accountId };
		case 'register-node':
			return { CorrelationId: correlationId, TenantId: accountId, Name: command.node };
		case 'revoke-node-key':
			return { TenantId: accountId, Node: command.node };
		case 'set-setting':
			return { TenantId: accountId, Name: command.name, Value: command.value };
	}
}

function mockAnswer(command: Command, accountId: string, correlationId: string): Response {
	const origin = getBestEndpoint();
	switch (command.action) {
		case 'mint-key':
			return json(mockMintKey(accountId, command.label, origin), 201);
		case 'revoke-key':
			return json(mockRevokeKey(), 201);
		case 'register-node': {
			const registered = mockRegisterNode(accountId, command.node, correlationId, origin);
			return typeof registered === 'string' ? json({ error: registered }, 400) : json(registered, 201);
		}
		case 'revoke-node-key': {
			const revoked = mockRevokeNodeKey(command.node);
			return typeof revoked === 'string' ? json({ error: revoked }, 400) : json(revoked, 201);
		}
		case 'set-setting': {
			const set = mockSetSetting(accountId, command.name, command.value);
			return typeof set === 'string' ? json({ error: set }, 400) : json(set, 201);
		}
	}
}

const answers = (action: AccountAction) => action === 'mint-key' || action === 'register-node';

export async function sendAccountCommand(event: RequestEvent): Promise<Response> {
	const refused = refuseAccount(event);
	if (refused) return refused;
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	let body: unknown;
	try {
		body = await event.request.json();
	} catch {
		return json({ error: NOT_A_COMMAND }, 400);
	}
	const command = commandOf(body);
	if (typeof command === 'string') return json({ error: command }, 400);
	const accountId = event.locals.accountId;
	const correlationId = crypto.randomUUID();
	if (isMockMode()) return mockAnswer(command, accountId, correlationId);
	if (!getApiOrigin()) return json({ error: 'The Windlet API is not configured.' }, 503);
	let accepted: (Partial<CommandAccepted> & { answer?: unknown }) | null;
	try {
		accepted = (await sendCloudEventCommand(event, createCloudEvent({ source: 'windlet-ui', ...COMMANDS[command.action], payload: payloadOf(command, accountId, correlationId) }))) as typeof accepted;
	} catch (err) {
		console.error(`[proxy] ${event.url.pathname} ${command.action}: ${err instanceof FetchError || err instanceof SurfaceError ? err.message : err instanceof Error ? err.name : 'the command failed'}`);
		return refusalOf(err);
	}
	const done = { id: accepted?.id ?? null, correlationId: accepted?.correlationId ?? null };
	if (!answers(command.action)) return json(done, 201);
	const answer = accepted?.answer;
	if (!answer || typeof answer !== 'object' || typeof (answer as { access_token?: unknown }).access_token !== 'string') {
		console.error(`[proxy] ${event.url.pathname} ${command.action}: the 201 carried no key`);
		return json({ error: NO_KEY }, 502);
	}
	return json({ ...done, answer: withPublicOrigin(answer, getApiOrigin(), getPublicOrigin()) }, 201);
}
