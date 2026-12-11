import type { RequestEvent } from '@sveltejs/kit';
import type { CommandAccepted } from '#lib/apiTypes.js';
import { isNodeName, isOrderId } from '#lib/ids.js';
import { isOrderUuid, isOrderOutput, MODEL_NAME_MAX, MODEL_PATH_MAX } from '#lib/models.js';
import { isModelPrefix, isModelTag, TAG_RULE } from '#lib/modelsPage.js';
import { isModelResultsKey, isStorageKey, MODEL_RESULTS_MAX } from '#lib/playground.js';
import { RESULTS_MAX_BYTES, resultsBytesOf } from '#lib/results.js';
import { isUntil } from '#lib/expiry.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { FetchError } from './fetchTyped';
import { mockClearModelKey, mockCompleteUpload, mockDeleteObject, mockForgetOutput, mockLoadModel, mockMintKey, mockNameModel, mockPlaceOrder, mockStopJob, mockRegisterNode, mockRequestUpload, mockRevokeKey, mockRevokeNodeKey, mockSetModelKey, mockSetOrderResults, mockSetSetting, mockTagModel } from './mockData';
import { refusalOf, refuseAccount, refuseNotOwnAccount, routeAccount } from './proxy';
import { sanitiseText, UnencodableInputError } from './sanitise';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { SurfaceError } from './surface';
import { withPublicOrigin } from './publicOrigin';
import { getApiOrigin, getBestEndpoint, getPublicOrigin, isMockMode, json } from './utils';

const LABEL_MAX = 80;
const VALUE_MAX = 256;
const REASON_MAX = 200;
const SETTING_NAME = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/;
const NODE_SETTING_NAME = /^[a-z][a-z0-9_]{0,63}$/;
const NOT_A_COMMAND = 'The request is not a command of the account page.';
const IMAGE_MAX = 512;
const ARGS_MAX = 64;
const ARG_MAX = 1024;
const DEADLINE_MAX = 604800;
const INPUTS_MAX = 100;
const PORT_MIN = 1024;
const PORT_MAX = 65535;
const DISK_BYTES_MAX = 1024 ** 4;
const UPLOAD_BYTES_MAX = 1024 ** 3;
const UPLOAD_ID = /^[A-Za-z0-9_-]{1,128}$/;
const NO_UPLOAD = 'The Windlet API answered without the upload. Try again.';
const MODEL_MAX = 128;
const NOT_A_NODE_NAME = 'A node name is one word of lowercase letters, digits and hyphens, such as lab-a.';
const NO_KEY = 'The Windlet API answered without the key. Try again.';
const NO_SCRIPT = 'The Windlet API answered without the startup script. Reload this page before asking for another: a new script replaces any already issued.';
const MODEL_KEY_MIN = 20;
const MODEL_KEY_MAX = 512;
const MODEL_PROVIDER = 'openai';
const FEEDBACK_MAX = 4000;
const FEEDBACK_ID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const KEY_ID = /^[a-z0-9]{1,64}$/;
const PAGE_PATH = /^\/[^?#]*$/;
const PAGE_MAX = 300;
const CONTEXT_KEY = /^[A-Za-z][A-Za-z0-9]{0,39}$/;
const CONTEXT_ENTRIES = 24;
const CONTEXT_VALUE_MAX = 300;
const TRAIL_LINES = 20;
const TRAIL_LINE_MAX = 160;
const NOT_A_MODEL_KEY = `The key is one line with no spaces, of ${MODEL_KEY_MIN} to ${MODEL_KEY_MAX} characters.`;
const MODEL_KEY_NOT_SET = 'The key could not be saved just now. Reload this page in a moment, and set it again if it does not show.';

const COMMANDS = {
	'mint-key': { type: 'GenerateApiKey', dataschema: 'generate-api-key/1.0' },
	'revoke-key': { type: 'RevokeApiKey', dataschema: 'revoke-api-key/1.0' },
	'register-node': { type: 'RegisterNode', dataschema: 'register-node/1.0' },
	'onboard-node': { type: 'OnboardNode', dataschema: 'onboard-node/1.0' },
	'revoke-node-key': { type: 'RevokeNodeKey', dataschema: 'revoke-node-key/1.0' },
	'set-setting': { type: 'SetSetting', dataschema: 'set-setting/1.0' },
	'set-node-setting': { type: 'SetNodeSetting', dataschema: 'set-node-setting/1.0' },
	'set-model-key': { type: 'SetModelProviderKey', dataschema: 'set-model-provider-key/1.0' },
	'clear-model-key': { type: 'ClearModelProviderKey', dataschema: 'clear-model-provider-key/1.0' },
	'run-job': { type: 'RunJob', dataschema: 'run-job/1.0' },
	'stop-job': { type: 'StopJob', dataschema: 'stop-job/1.0' },
	'request-upload': { type: 'RequestUpload', dataschema: 'request-upload/1.0' },
	'complete-upload': { type: 'CompleteUpload', dataschema: 'complete-upload/1.0' },
	'delete-objects': { type: 'DeleteObjects', dataschema: 'delete-objects/1.0' },
	'forget-job-output': { type: 'ForgetJobOutput', dataschema: 'forget-job-output/1.0' },
	'set-expiry': { type: 'SetExpiry', dataschema: 'set-expiry/1.0' },
	'name-model': { type: 'NameModel', dataschema: 'name-model/1.0' },
	'rename-model': { type: 'NameModel', dataschema: 'name-model/2.0' },
	'tag-model': { type: 'TagModel', dataschema: 'tag-model/1.0' },
	'untag-model': { type: 'UntagModel', dataschema: 'untag-model/1.0' },
	'set-order-results': { type: 'SetOrderResults', dataschema: 'set-order-results/1.0' },
	'submit-feedback': { type: 'SubmitFeedback', dataschema: 'submit-feedback/1.0' },
	'close-account': { type: 'CloseAccount', dataschema: 'close-account/1.0' }
} as const;

export type AccountAction = keyof typeof COMMANDS;

type Command =
	| { action: 'mint-key'; label: string }
	| { action: 'revoke-key'; keyId: string }
	| { action: 'register-node' | 'onboard-node' | 'revoke-node-key'; node: string }
	| { action: 'set-setting'; name: string; value: string }
	| { action: 'set-node-setting'; node: string; name: string; value: number | null }
	| { action: 'set-model-key'; key: string }
	| { action: 'clear-model-key' }
	| { action: 'close-account'; reason: string }
	| { action: 'run-job'; on: RunOn; image: string; args: string[]; inputs: string[]; deadlineSeconds: number; port: number | null; diskBytes: number | null }
	| { action: 'stop-job'; order: string }
	| { action: 'request-upload'; key: string; bytes: number }
	| { action: 'complete-upload'; upload: string }
	| { action: 'delete-objects'; key: string }
	| { action: 'forget-job-output'; order: string }
	| { action: 'set-expiry'; key: string; until: string }
	| { action: 'set-expiry'; order: string; until: string }
	| { action: 'name-model'; order: string; path: string; name: string }
	| { action: 'rename-model'; model: string; name: string }
	| { action: 'tag-model' | 'untag-model'; model: string; tag: string }
	| { action: 'set-order-results'; order: string; markdown: string }
	| { action: 'submit-feedback'; feedbackId: string; message: string; page: string | null; context: Record<string, string>; trail: string[] };

type RunOn = { Model: string };

function modelOf(model: unknown): RunOn | string {
	const refused = `Model is a card's model as the menu lists it under your machines, at most ${MODEL_MAX} characters.`;
	if (typeof model !== 'string' || model.length > MODEL_MAX) return refused;
	try {
		const clean = sanitiseText(model, MODEL_MAX);
		return clean ? { Model: clean } : refused;
	} catch (err) {
		if (err instanceof UnencodableInputError) return refused;
		throw err;
	}
}

function runOnOf(size: unknown, offer: unknown, filter: unknown, model: unknown): RunOn | string {
	if ([size, offer, filter].some((v) => v !== undefined && v !== null)) return 'Model names the card to run on: an order names no Size, Offer or Filter.';
	return modelOf(model);
}

function isAction(value: unknown): value is AccountAction {
	return typeof value === 'string' && Object.hasOwn(COMMANDS, value);
}

function cleanOrNothing(value: unknown, max: number): string {
	try {
		return sanitiseText(value, max);
	} catch (err) {
		if (err instanceof UnencodableInputError) return '';
		throw err;
	}
}

function contextOf(value: unknown): Record<string, string> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	const kept = Object.entries(value)
		.filter(([key]) => CONTEXT_KEY.test(key))
		.map(([key, text]) => [key, cleanOrNothing(text, CONTEXT_VALUE_MAX)] as const)
		.filter(([, text]) => text);
	return Object.fromEntries(kept.slice(0, CONTEXT_ENTRIES));
}

function trailOf(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return value
		.map((line) => cleanOrNothing(line, TRAIL_LINE_MAX))
		.filter(Boolean)
		.slice(-TRAIL_LINES);
}

function feedbackOf(feedbackId: unknown, message: unknown, page: unknown, context: unknown, trail: unknown): Command | string {
	if (typeof feedbackId !== 'string' || !FEEDBACK_ID.test(feedbackId)) return 'feedbackId is a UUID you mint for this message.';
	if (typeof message !== 'string' || message.length > FEEDBACK_MAX) return `message is your words, at most ${FEEDBACK_MAX} characters.`;
	const words = cleanOrNothing(message, FEEDBACK_MAX);
	if (!words) return 'message is your words: write something to send.';
	const path = typeof page === 'string' && page.length <= PAGE_MAX && PAGE_PATH.test(page) ? cleanOrNothing(page, PAGE_MAX) : '';
	return { action: 'submit-feedback', feedbackId, message: words, page: path || null, context: contextOf(context), trail: trailOf(trail) };
}

function closeOf(reason: unknown): Command | string {
	const refused = `reason is why you close the account, in at most ${REASON_MAX} characters, or left out.`;
	if (reason === undefined || reason === null) return { action: 'close-account', reason: '' };
	if (typeof reason !== 'string' || reason.trim().length > REASON_MAX) return refused;
	try {
		return { action: 'close-account', reason: sanitiseText(reason, REASON_MAX) };
	} catch (err) {
		if (err instanceof UnencodableInputError) return err.message;
		throw err;
	}
}

function runJobOf(body: Record<string, unknown>): Command | string {
	const { size, offer, filter, model, image, args, inputs, deadlineSeconds, maxPricePerSecond, port, diskBytes } = body;
	const on = runOnOf(size, offer, filter, model);
	if (typeof on === 'string') return on;
	if (typeof image !== 'string' || image.length > IMAGE_MAX) return `Image is a reference of at most ${IMAGE_MAX} characters.`;
	if (!Array.isArray(args) || args.length > ARGS_MAX || !args.every((a) => typeof a === 'string' && a.length <= ARG_MAX && a.isWellFormed())) return `Args are at most ${ARGS_MAX} arguments of at most ${ARG_MAX} characters each.`;
	const keys = inputs ?? [];
	if (!Array.isArray(keys) || keys.length > INPUTS_MAX || !keys.every((k) => typeof k === 'string' && (isStorageKey(k) || isOrderOutput(k))) || new Set(keys).size !== keys.length) return `Inputs are at most ${INPUTS_MAX} different keys of your storage, such as data/train.txt, or an order's output, such as orders/<its id>/.`;
	if (typeof deadlineSeconds !== 'number' || !Number.isInteger(deadlineSeconds) || deadlineSeconds < 1 || deadlineSeconds > DEADLINE_MAX) return `DeadlineSeconds is a whole number from 1 to ${DEADLINE_MAX}.`;
	if (maxPricePerSecond !== undefined && maxPricePerSecond !== null) return 'MaxPricePerSecond is not taken: a card of your own has no price.';
	const listens = port ?? null;
	if (listens !== null && (typeof listens !== 'number' || !Number.isInteger(listens) || listens < PORT_MIN || listens > PORT_MAX)) return `Port is a whole number from ${PORT_MIN} to ${PORT_MAX}.`;
	const disk = diskBytes ?? null;
	if (disk !== null && (typeof disk !== 'number' || !Number.isSafeInteger(disk) || disk < 1 || disk > DISK_BYTES_MAX)) return 'DiskBytes is the disk the job is given, in bytes, up to 1 TiB.';
	try {
		const clean = sanitiseText(image, IMAGE_MAX);
		return clean ? { action: 'run-job', on, image: clean, args: args as string[], inputs: keys as string[], deadlineSeconds, port: listens, diskBytes: disk } : 'Image is a reference such as busybox.';
	} catch (err) {
		if (err instanceof UnencodableInputError) return err.message;
		throw err;
	}
}

function uploadOf(body: Record<string, unknown>): Command | string {
	const { action, key, bytes, upload } = body;
	if (action === 'complete-upload') return typeof upload === 'string' && UPLOAD_ID.test(upload) ? { action, upload } : 'upload is the id request-upload answered.';
	if (typeof key !== 'string' || !(isStorageKey(key) || isModelResultsKey(key))) return "key is a key of your storage, such as data/train.txt, or a model's results, orders/<order>/<model folder>/results.md.";
	if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > UPLOAD_BYTES_MAX) return 'bytes is the size of the file, 1 B to 1 GiB from this page.';
	if (isModelResultsKey(key) && bytes > MODEL_RESULTS_MAX) return "bytes: a model's results.md is at most 256 KiB.";
	return { action: 'request-upload', key, bytes };
}

function expiryOf(key: unknown, order: unknown, until: unknown): Command | string {
	if (!isUntil(until)) return 'until is a moment to come within 3650 days, deleted or default.';
	if (key !== undefined && order !== undefined) return 'key or order, not both.';
	if (typeof key === 'string' && isStorageKey(key)) return { action: 'set-expiry', key, until };
	if (key === undefined && isOrderId(order)) return { action: 'set-expiry', order, until };
	return key !== undefined ? 'key is the key of one of your objects, as Storage lists it.' : 'order is the id of one of your orders whose output is stored.';
}

function modelNameOf(order: unknown, path: unknown, name: unknown): Command | string {
	if (!isOrderUuid(order)) return 'order is the id of one of your orders whose output is stored.';
	if (typeof path !== 'string' || path.length === 0 || path.length > MODEL_PATH_MAX) return "path is the model file's path in the order's output, as Models lists it.";
	if (name !== undefined && typeof name !== 'string') return 'name is text.';
	try {
		const clean = sanitiseText(name, MODEL_NAME_MAX + 1);
		return clean.length > MODEL_NAME_MAX ? `name is at most ${MODEL_NAME_MAX} characters.` : { action: 'name-model', order, path, name: clean };
	} catch (err) {
		if (err instanceof UnencodableInputError) return err.message;
		throw err;
	}
}

const NOT_A_MODEL = 'model is one of your models, as Models lists it.';

function renameOf(model: unknown, name: unknown): Command | string {
	if (!isModelPrefix(model)) return NOT_A_MODEL;
	if (name !== undefined && typeof name !== 'string') return 'name is text.';
	try {
		const clean = sanitiseText(name, MODEL_NAME_MAX + 1);
		return clean.length > MODEL_NAME_MAX ? `name is at most ${MODEL_NAME_MAX} characters.` : { action: 'rename-model', model, name: clean };
	} catch (err) {
		if (err instanceof UnencodableInputError) return err.message;
		throw err;
	}
}

function tagOf(action: 'tag-model' | 'untag-model', model: unknown, tag: unknown): Command | string {
	if (!isModelPrefix(model)) return NOT_A_MODEL;
	return isModelTag(tag) ? { action, model, tag } : TAG_RULE;
}

function orderResultsOf(order: unknown, markdown: unknown): Command | string {
	if (!isOrderId(order)) return 'order is the id of one of your orders that has ended.';
	if (typeof markdown !== 'string') return 'markdown is the results as text, or empty to clear them.';
	if (/[\uD800-\uDFFF]/.test(markdown.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ''))) return 'markdown is text with no unpaired surrogate.';
	return resultsBytesOf(markdown) > RESULTS_MAX_BYTES ? 'markdown is at most 256 KiB of UTF-8.' : { action: 'set-order-results', order, markdown };
}

function commandOf(body: unknown): Command | string {
	if (!body || typeof body !== 'object' || Array.isArray(body)) return NOT_A_COMMAND;
	const { action, keyId, label, node, name, value, key, feedbackId, message, page, context, trail, order, reason, until } = body as Record<string, unknown>;
	if (!isAction(action)) return 'action is mint-key, revoke-key, register-node, onboard-node, revoke-node-key, set-setting, set-node-setting, set-model-key, clear-model-key, run-job, stop-job, request-upload, complete-upload, delete-objects, forget-job-output, set-expiry, name-model, rename-model, tag-model, untag-model, set-order-results, submit-feedback or close-account.';
	if (action === 'request-upload' || action === 'complete-upload') return uploadOf(body as Record<string, unknown>);
	if (action === 'clear-model-key') return { action };
	if (action === 'delete-objects') return typeof key === 'string' && (isStorageKey(key) || isModelResultsKey(key)) ? { action, key } : 'key is the key of one of your objects, as Storage lists it.';
	if (action === 'forget-job-output') return isOrderId(order) ? { action, order } : 'order is the id of one of your orders whose output is stored.';
	if (action === 'set-expiry') return expiryOf(key, order, until);
	if (action === 'name-model') return modelNameOf(order, (body as Record<string, unknown>).path, name);
	if (action === 'rename-model') return renameOf((body as Record<string, unknown>).model, name);
	if (action === 'tag-model' || action === 'untag-model') return tagOf(action, (body as Record<string, unknown>).model, (body as Record<string, unknown>).tag);
	if (action === 'set-order-results') return orderResultsOf(order, (body as Record<string, unknown>).markdown);
	if (action === 'close-account') return closeOf(reason);
	if (action === 'submit-feedback') return feedbackOf(feedbackId, message, page, context, trail);
	if (action === 'set-model-key') {
		const trimmed = typeof key === 'string' ? key.trim() : '';
		return trimmed.length >= MODEL_KEY_MIN && trimmed.length <= MODEL_KEY_MAX && !/\s/.test(trimmed) ? { action, key: trimmed } : NOT_A_MODEL_KEY;
	}
	if (action === 'run-job') return runJobOf(body as Record<string, unknown>);
	if (action === 'stop-job') return isOrderUuid(order) ? { action, order } : 'order is the id of one of your orders that has not ended.';
	if (action === 'revoke-key') return typeof keyId === 'string' && KEY_ID.test(keyId) ? { action, keyId } : 'keyId is the id of one of the keys the account page lists.';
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
	if (action === 'set-node-setting') {
		if (!isNodeName(node)) return NOT_A_NODE_NAME;
		if (typeof name !== 'string' || !NODE_SETTING_NAME.test(name)) return 'name is one of the settings get-node-settings lists, such as image_bound_bytes.';
		if (value !== null && (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)) return "value is a whole number in the setting's unit, or null to put it back to the machine's own.";
		return { action, node, name, value };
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
			return { TenantId: accountId, KeyId: command.keyId };
		case 'register-node':
			return { CorrelationId: correlationId, TenantId: accountId, Name: command.node };
		case 'onboard-node':
			return { TenantId: accountId, Name: command.node };
		case 'revoke-node-key':
			return { TenantId: accountId, Node: command.node };
		case 'set-setting':
			return { TenantId: accountId, Name: command.name, Value: command.value };
		case 'set-node-setting':
			return { TenantId: accountId, Node: command.node, Name: command.name, Value: command.value };
		case 'set-model-key':
			return { TenantId: accountId, Provider: MODEL_PROVIDER, ProviderKey: command.key };
		case 'clear-model-key':
			return { TenantId: accountId, Provider: MODEL_PROVIDER };
		case 'close-account':
			return command.reason ? { Reason: command.reason } : {};
		case 'run-job':
			return {
				CorrelationId: correlationId,
				TenantId: accountId,
				...command.on,
				Image: command.image,
				...(command.args.length > 0 ? { Args: command.args } : {}),
				...(command.inputs.length > 0 ? { Inputs: command.inputs } : {}),
				DeadlineSeconds: command.deadlineSeconds,
				...(command.port !== null ? { Port: command.port } : {}),
				...(command.diskBytes !== null ? { DiskBytes: command.diskBytes } : {})
			};
		case 'stop-job':
			return { CorrelationId: command.order, TenantId: accountId };
		case 'request-upload':
			return { TenantId: accountId, Key: command.key, Bytes: command.bytes };
		case 'complete-upload':
			return { TenantId: accountId, Upload: command.upload };
		case 'delete-objects':
			return { TenantId: accountId, Key: command.key };
		case 'forget-job-output':
			return { TenantId: accountId, Order: command.order };
		case 'set-expiry':
			return { TenantId: accountId, ...('key' in command ? { Key: command.key } : { Order: command.order }), Until: command.until };
		case 'name-model':
			return { TenantId: accountId, Order: command.order, Path: command.path, Name: command.name || null };
		case 'rename-model':
			return { TenantId: accountId, Model: command.model, Name: command.name || null };
		case 'tag-model':
		case 'untag-model':
			return { TenantId: accountId, Model: command.model, Tag: command.tag };
		case 'set-order-results':
			return { TenantId: accountId, Order: command.order, Markdown: command.markdown };
		case 'submit-feedback':
			return {
				FeedbackId: command.feedbackId,
				TenantId: accountId,
				Message: command.message,
				...(command.page ? { Page: command.page } : {}),
				...(Object.keys(command.context).length > 0 ? { Context: command.context } : {}),
				...(command.trail.length > 0 ? { Trail: command.trail } : {})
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
		case 'onboard-node':
			return json({ error: 'A startup script needs the real platform: mock mode has no machine to claim it.' }, 400);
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
		case 'run-job': {
			const placed = command.port !== null ? mockLoadModel(correlationId) : mockPlaceOrder(correlationId, command.inputs);
			return typeof placed === 'string' ? json({ error: placed }, 400) : json(placed, 201);
		}
		case 'stop-job': {
			const stopped = mockStopJob(command.order);
			return typeof stopped === 'string' ? json({ error: stopped }, 400) : json(stopped, 201);
		}
		case 'request-upload':
			return json(mockRequestUpload(accountId, command.key, command.bytes, correlationId), 201);
		case 'complete-upload': {
			const completed = mockCompleteUpload(command.upload, correlationId);
			return typeof completed === 'string' ? json({ error: completed }, 400) : json(completed, 201);
		}
		case 'delete-objects': {
			const deleted = mockDeleteObject(command.key, correlationId);
			return typeof deleted === 'string' ? json({ error: deleted }, 400) : json(deleted, 201);
		}
		case 'forget-job-output': {
			const forgot = mockForgetOutput(command.order, correlationId);
			return typeof forgot === 'string' ? json({ error: forgot }, 400) : json(forgot, 201);
		}
		case 'set-order-results': {
			const set = mockSetOrderResults(command.order, command.markdown, correlationId);
			return typeof set === 'string' ? json({ error: set }, 400) : json(set, 201);
		}
		case 'rename-model': {
			const named = mockNameModel(command.model, command.name, correlationId);
			return typeof named === 'string' ? json({ error: named }, 400) : json(named, 201);
		}
		case 'tag-model':
		case 'untag-model': {
			const tagged = mockTagModel(command.model, command.tag, command.action === 'tag-model', correlationId);
			return typeof tagged === 'string' ? json({ error: tagged }, 400) : json(tagged, 201);
		}
		case 'submit-feedback':
		case 'set-node-setting':
		case 'set-expiry':
		case 'name-model':
		case 'close-account':
			return json({ id: correlationId, correlationId }, 201);
	}
}

const answers = (action: AccountAction) => action === 'mint-key' || action === 'register-node' || action === 'onboard-node' || action === 'request-upload';

const answerField = (action: AccountAction) => (action === 'onboard-node' ? 'startup_script' : action === 'request-upload' ? 'upload' : 'access_token');

function scriptOnPublicOrigin(answer: object, apiOrigin: string, publicOrigin: string): object {
	const script = (answer as { startup_script?: unknown }).startup_script;
	if (typeof script !== 'string' || !apiOrigin || !publicOrigin) return answer;
	return { ...answer, startup_script: script.replaceAll(apiOrigin, publicOrigin) };
}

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
	const notOwn = command.action === 'close-account' ? refuseNotOwnAccount(event) : null;
	if (notOwn) return notOwn;
	const accountId = routeAccount(event);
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
	if (!answer || typeof answer !== 'object' || typeof (answer as Record<string, unknown>)[answerField(command.action)] !== 'string') {
		const script = command.action === 'onboard-node';
		const upload = command.action === 'request-upload';
		console.error(`[proxy] ${event.url.pathname} ${command.action}: the 201 carried no ${script ? 'script' : upload ? 'upload' : 'key'}`);
		return json({ error: script ? NO_SCRIPT : upload ? NO_UPLOAD : NO_KEY }, 502);
	}
	if (command.action === 'request-upload') return json({ ...done, answer }, 201);
	return json({ ...done, answer: withPublicOrigin(scriptOnPublicOrigin(answer, getApiOrigin(), getPublicOrigin()), getApiOrigin(), getPublicOrigin()) }, 201);
}
