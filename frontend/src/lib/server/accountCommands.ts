import type { RequestEvent } from '@sveltejs/kit';
import type { CommandAccepted } from '#lib/apiTypes.js';
import { isNodeName } from '#lib/ids.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { FetchError } from './fetchTyped';
import { mockClearModelKey, mockMintKey, mockRegisterNode, mockRevokeKey, mockRevokeNodeKey, mockSetModelKey, mockSetSetting } from './mockData';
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
const IMAGE_MAX = 512;
const ARGS_MAX = 64;
const ARG_MAX = 1024;
const DEADLINE_MAX = 604800;
const SIZE_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
const NOT_A_NODE_NAME = 'A node name is one word of lowercase letters, digits and hyphens, such as lab-a.';
const NO_KEY = 'The Windlet API answered without the key. Try again.';
const MODEL_KEY_MAX = 512;
const MODEL_PROVIDER = 'openai';
const NOT_A_MODEL_KEY = `The key is one line with no spaces, of at most ${MODEL_KEY_MAX} characters.`;
// No details: an error string could carry the request back, key and all.
const MODEL_KEY_NOT_SET = 'The key could not be saved just now. Reload this page in a moment, and set it again if it does not show.';

const COMMANDS = {
	'mint-key': { type: 'GenerateApiKey', dataschema: 'generate-api-key/1.0' },
	'revoke-key': { type: 'RevokeApiKey', dataschema: 'revoke-api-key/1.0' },
	'register-node': { type: 'RegisterNode', dataschema: 'register-node/1.0' },
	'revoke-node-key': { type: 'RevokeNodeKey', dataschema: 'revoke-node-key/1.0' },
	'set-setting': { type: 'SetSetting', dataschema: 'set-setting/1.0' },
	'set-model-key': { type: 'SetModelProviderKey', dataschema: 'set-model-provider-key/1.0' },
	'clear-model-key': { type: 'ClearModelProviderKey', dataschema: 'clear-model-provider-key/1.0' },
	'run-job': { type: 'RunJob', dataschema: 'run-job/1.0' }
} as const;

export type AccountAction = keyof typeof COMMANDS;

type Command =
	| { action: 'mint-key'; label: string }
	| { action: 'revoke-key' }
	| { action: 'register-node' | 'revoke-node-key'; node: string }
	| { action: 'set-setting'; name: string; value: string }
	| { action: 'set-model-key'; key: string }
	| { action: 'clear-model-key' }
	| { action: 'run-job'; size: string; image: string; args: string[]; deadlineSeconds: number };

function isAction(value: unknown): value is AccountAction {
	return typeof value === 'string' && Object.hasOwn(COMMANDS, value);
}

function runJobOf(size: unknown, image: unknown, args: unknown, deadlineSeconds: unknown): Command | string {
	if (typeof size !== 'string' || !SIZE_NAME.test(size)) return 'Size is a name from the menu.';
	if (typeof image !== 'string' || image.length > IMAGE_MAX) return `Image is a reference of at most ${IMAGE_MAX} characters.`;
	if (!Array.isArray(args) || args.length > ARGS_MAX || !args.every((a) => typeof a === 'string' && a.length <= ARG_MAX && a.isWellFormed())) return `Args are at most ${ARGS_MAX} arguments of at most ${ARG_MAX} characters each.`;
	if (typeof deadlineSeconds !== 'number' || !Number.isInteger(deadlineSeconds) || deadlineSeconds < 1 || deadlineSeconds > DEADLINE_MAX) return `DeadlineSeconds is a whole number from 1 to ${DEADLINE_MAX}.`;
	try {
		const clean = sanitiseText(image, IMAGE_MAX);
		return clean ? { action: 'run-job', size, image: clean, args: args as string[], deadlineSeconds } : 'Image is a reference such as busybox.';
	} catch (err) {
		if (err instanceof UnencodableInputError) return err.message;
		throw err;
	}
}

function commandOf(body: unknown): Command | string {
	if (!body || typeof body !== 'object' || Array.isArray(body)) return NOT_A_COMMAND;
	const { action, label, node, name, value, size, image, args, deadlineSeconds, key } = body as Record<string, unknown>;
	if (!isAction(action)) return 'action is mint-key, revoke-key, register-node, revoke-node-key, set-setting, set-model-key, clear-model-key or run-job.';
	if (action === 'clear-model-key') return { action };
	if (action === 'set-model-key') {
		const trimmed = typeof key === 'string' ? key.trim() : '';
		return trimmed.length > 0 && trimmed.length <= MODEL_KEY_MAX && !/\s/.test(trimmed) ? { action, key: trimmed } : NOT_A_MODEL_KEY;
	}
	if (action === 'run-job') return runJobOf(size, image, args, deadlineSeconds);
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
		case 'set-model-key':
			return { TenantId: accountId, Provider: MODEL_PROVIDER, ProviderKey: command.key };
		case 'clear-model-key':
			return { TenantId: accountId, Provider: MODEL_PROVIDER };
		case 'run-job':
			return {
				CorrelationId: correlationId,
				TenantId: accountId,
				Size: command.size,
				Image: command.image,
				...(command.args.length > 0 ? { Args: command.args } : {}),
				DeadlineSeconds: command.deadlineSeconds
			};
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
		case 'set-model-key':
			return json(mockSetModelKey(command.key), 201);
		case 'clear-model-key':
			return json(mockClearModelKey(), 201);
		case 'run-job':
			return json({ id: correlationId, correlationId }, 201);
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
		if (command.action === 'set-model-key') {
			const status = err instanceof FetchError ? err.status : 502;
			console.error(`[proxy] ${event.url.pathname} ${command.action}: answered ${status}`);
			return json({ error: status === 401 ? 'Sign in again to change this.' : MODEL_KEY_NOT_SET }, status === 401 ? 401 : 502);
		}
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
