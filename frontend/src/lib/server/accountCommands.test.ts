import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOCK_ACCOUNT_ID, MOCK_NODE, MOCK_RETIRED_NODE } from '#lib/mockFixtures.js';
import { sendAccountCommand } from './accountCommands';
import { forgetMockState, mockAccount, mockJobLogs, mockNodeDetail, mockNodes, mockOverview, mockReceiveUpload, mockStorage } from './mockData';
import { forgetSurfaces } from './surface';
import { KEY_MINTED, KEY_REVOKED, NO_SUCH_NODE, NODE_REGISTERED, NOT_A_VALUE, SETTING_SET, SIMULATED_NODE_NAME } from './testAnswers';
import { answer, asFetch, servingApi } from './testApi';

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
const API = 'http://localhost:5180';
const COMMANDS = `${API}/api/best/tenants/${ME}/commands`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface As {
	accountId?: string;
	isAuthenticated?: boolean;
}

function postFor(fetchFn: typeof fetch, body: unknown, as: As = {}): RequestEvent {
	const url = new URL(`https://windlet.example/accounts/${as.accountId ?? ME}/account`);
	return {
		params: { accountId: as.accountId ?? ME },
		locals: { isAuthenticated: as.isAuthenticated ?? true, accountId: ME, userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) })
	} as unknown as RequestEvent;
}

const sent = (fetchFn: ReturnType<typeof servingApi>) =>
	fetchFn.mock.calls.filter(([url]) => url === COMMANDS).map(([, init]) => JSON.parse((init as RequestInit).body as string) as { type: string; dataschema: string; data: Record<string, unknown> });

const authorisation = (fetchFn: ReturnType<typeof servingApi>) =>
	fetchFn.mock.calls.filter(([url]) => url === COMMANDS).map(([, init]) => new Headers((init as RequestInit).headers).get('Authorization'));

afterEach(() => {
	forgetSurfaces();
	forgetMockState();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	env.SITE_URL = '';
	vi.restoreAllMocks();
});

const RESULTS_ORDER = '57a2f42c-0000-4000-8000-000000000001';

describe("the Overview's order", () => {
	const ORDER = { action: 'run-job', model: 'NVIDIA RTX PRO 6000 Blackwell', image: ' busybox ', args: ['echo', 'hello'], deadlineSeconds: 300 };

	it('places it with run-job under a fresh id, the image cleaned', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), ORDER));
		expect(res.status).toBe(201);
		const [command] = sent(fetchFn);
		expect(command).toMatchObject({ type: 'RunJob', dataschema: 'run-job/1.0', data: { TenantId: ME, Model: 'NVIDIA RTX PRO 6000 Blackwell', Image: 'busybox', Args: ['echo', 'hello'], DeadlineSeconds: 300 } });
		expect(String(command?.data.CorrelationId)).toMatch(UUID);
	});

	it("orders a card of the account's own machines by its model, with no most a second may cost", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		await sendAccountCommand(postFor(asFetch(fetchFn), { ...ORDER, maxPricePerSecond: null }));
		const [order] = sent(fetchFn);
		expect(order?.data).toMatchObject({ Model: 'NVIDIA RTX PRO 6000 Blackwell', Image: 'busybox' });
		expect(Object.keys(order?.data ?? {})).not.toContain('Size');
		expect(Object.keys(order?.data ?? {})).not.toContain('MaxPricePerSecond');
	});

	it.each([
		['Model', { model: '' }],
		['Model', { model: 'x'.repeat(129) }],
		['Model', { model: 7 }],
		['Model', { model: undefined }],
		['Size', { size: 'small' }],
		['Offer', { offer: 'rtx-5090' }],
		['Filter', { filter: 'cuda-24gb' }],
		['MaxPricePerSecond', { maxPricePerSecond: 0.00015 }]
	])('refuses an order naming %s wrongly, or anything but a card to run on, and sends nothing', async (field, bad) => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {});
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { ...ORDER, ...bad }));
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toContain(field);
		expect(sent(fetchFn)).toEqual([]);
	});

	it('leaves Args out when the command is empty, so the image runs as it is', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		await sendAccountCommand(postFor(asFetch(fetchFn), { ...ORDER, args: [] }));
		expect(Object.keys(sent(fetchFn)[0]?.data ?? {})).not.toContain('Args');
	});

	it.each([
		['Image', { image: '   ' }],
		['Image', { image: 'x'.repeat(513) }],
		['Args', { args: 'echo hello' }],
		['Args', { args: Array(65).fill('a') }],
		['Args', { args: ['x'.repeat(1025)] }],
		['DeadlineSeconds', { deadlineSeconds: 0 }],
		['DeadlineSeconds', { deadlineSeconds: 1.5 }],
		['DeadlineSeconds', { deadlineSeconds: 604801 }]
	])('refuses a bad %s, naming it, and sends nothing', async (field, bad) => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {});
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { ...ORDER, ...bad }));
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toContain(field);
		expect(sent(fetchFn)).toEqual([]);
	});
});

describe("the Playground's order and the files it reads", () => {
	const PLAN = { upload: 'a'.repeat(32), key: 'shakespeare.txt', bytes: 1115394, expires_at: '2026-11-10T20:00:00Z', single: { url: 'https://store.example/b/shakespeare.txt?X-Amz-Signature=s' } };
	const TRAIN = { action: 'run-job', model: 'NVIDIA GeForce RTX 5090', image: 'ghcr.io/x/couch@sha256:' + 'b'.repeat(64), args: ['--input-data-path', '/input/shakespeare.txt'], inputs: ['shakespeare.txt'], deadlineSeconds: 3600 };

	it('places an order with the keys it reads as Inputs, and leaves Inputs out when it reads none', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		await sendAccountCommand(postFor(asFetch(fetchFn), TRAIN));
		await sendAccountCommand(postFor(asFetch(fetchFn), { ...TRAIN, inputs: [] }));
		const [reads, none] = sent(fetchFn);
		expect(reads?.data).toMatchObject({ Model: 'NVIDIA GeForce RTX 5090', Inputs: ['shakespeare.txt'], DeadlineSeconds: 3600 });
		expect(Object.keys(none?.data ?? {})).not.toContain('Inputs');
	});

	it.each([[['../x']], [['orders/o-1/x']], [['a', 'a']], ['shakespeare.txt'], [[7]], [Array(101).fill(0).map((_, i) => `k${i}`)]])('refuses Inputs that are not different keys of the storage (%j), and sends nothing', async (inputs) => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {});
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { ...TRAIN, inputs }));
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toContain('Inputs');
		expect(sent(fetchFn)).toEqual([]);
	});

	it('asks for an upload with request-upload, its key and size, and passes the upload it answers through as served', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1', answer: PLAN }) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'request-upload', key: 'shakespeare.txt', bytes: 1115394 }));
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual({ id: 'c-1', correlationId: 'c-1', answer: PLAN });
		expect(sent(fetchFn)[0]).toMatchObject({ type: 'RequestUpload', dataschema: 'request-upload/1.0', data: { TenantId: ME, Key: 'shakespeare.txt', Bytes: 1115394 } });
	});

	it("asks for an upload of a model's results.md into its folder of an order's output, and deletes it by its key", async () => {
		env.WINDLET_API_URL = API;
		const key = `orders/${RESULTS_ORDER}/peft-epoch-1/results.md`;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1', answer: PLAN }) });
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'request-upload', key, bytes: 256 * 1024 }))).status).toBe(201);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'delete-objects', key }))).status).toBe(201);
		expect(sent(fetchFn).map((c) => c.data)).toMatchObject([{ Key: key, Bytes: 256 * 1024 }, { Key: key }]);
	});

	it('answers 502 when the 201 carries no upload', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'request-upload', key: 'k', bytes: 1 }));
		expect(res.status).toBe(502);
	});

	it('completes an upload with complete-upload and its id', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'complete-upload', upload: PLAN.upload }))).status).toBe(201);
		expect(sent(fetchFn)[0]).toMatchObject({ type: 'CompleteUpload', dataschema: 'complete-upload/1.0', data: { TenantId: ME, Upload: PLAN.upload } });
	});

	it("deletes an object with delete-objects and its key, and an order's output with forget-job-output and its order (Windlet.Ui#215)", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		const order = '0f8fad5b-d9cb-469f-a165-70867728950e';
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'delete-objects', key: 'models/checkpoint.pt' }))).status).toBe(201);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'forget-job-output', order }))).status).toBe(201);
		expect(sent(fetchFn)[0]).toMatchObject({ type: 'DeleteObjects', dataschema: 'delete-objects/1.0', data: { TenantId: ME, Key: 'models/checkpoint.pt' } });
		expect(sent(fetchFn)[0]?.data).not.toHaveProperty('Prefix');
		expect(sent(fetchFn)[1]).toMatchObject({ type: 'ForgetJobOutput', dataschema: 'forget-job-output/1.0', data: { TenantId: ME, Order: order } });
	});

	it("sets how long an object or an order's output is kept with set-expiry, its key or order and Until (Windlet.Ui#248)", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		const order = '0f8fad5b-d9cb-469f-a165-70867728950e';
		const until = new Date(Date.now() + 30 * 86_400_000).toISOString();
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-expiry', key: 'models/checkpoint.pt', until }))).status).toBe(201);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-expiry', order, until: 'deleted' }))).status).toBe(201);
		expect(sent(fetchFn)[0]).toMatchObject({ type: 'SetExpiry', dataschema: 'set-expiry/1.0', data: { TenantId: ME, Key: 'models/checkpoint.pt', Until: until } });
		expect(sent(fetchFn)[0]?.data).not.toHaveProperty('Order');
		expect(sent(fetchFn)[1]).toMatchObject({ type: 'SetExpiry', dataschema: 'set-expiry/1.0', data: { TenantId: ME, Order: order, Until: 'deleted' } });
	});

	it('names a model an order trained with name-model, its order, path and name, a blank name sending none (Windlet.Ui#252)', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		const order = '0f8fad5b-d9cb-469f-a165-70867728950e';
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'name-model', order, path: 'run/checkpoint.pt', name: '  Shakespeare  ' }))).status).toBe(201);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'name-model', order, path: 'run/checkpoint.pt', name: ' ' }))).status).toBe(201);
		expect(sent(fetchFn)[0]).toMatchObject({ type: 'NameModel', dataschema: 'name-model/1.0', data: { TenantId: ME, Order: order, Path: 'run/checkpoint.pt', Name: 'Shakespeare' } });
		expect(sent(fetchFn)[1]?.data).toMatchObject({ Name: null });
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'name-model', order, path: 'run/checkpoint.pt', name: 'a'.repeat(81) }))).status).toBe(400);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'name-model', order, path: '', name: 'x' }))).status).toBe(400);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'name-model', order: 'nope', path: 'run/checkpoint.pt', name: 'x' }))).status).toBe(400);
		expect(sent(fetchFn)).toHaveLength(2);
	});

	it('names a model by its prefix with name-model/2.0 and tags it one tag at a time, refusing a bad prefix or tag before sending (Windlet.Ui#276)', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		const model = 'models/synion/full154-epoch-3/';
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'rename-model', model, name: '  Synion full  ' }))).status).toBe(201);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'rename-model', model, name: '' }))).status).toBe(201);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'tag-model', model, tag: 'v5' }))).status).toBe(201);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'untag-model', model, tag: 'v5' }))).status).toBe(201);
		expect(sent(fetchFn)[0]).toMatchObject({ type: 'NameModel', dataschema: 'name-model/2.0', data: { TenantId: ME, Model: model, Name: 'Synion full' } });
		expect(sent(fetchFn)[1]?.data).toMatchObject({ Name: null });
		expect(sent(fetchFn)[2]).toMatchObject({ type: 'TagModel', dataschema: 'tag-model/1.0', data: { TenantId: ME, Model: model, Tag: 'v5' } });
		expect(sent(fetchFn)[3]).toMatchObject({ type: 'UntagModel', dataschema: 'untag-model/1.0', data: { TenantId: ME, Model: model, Tag: 'v5' } });
		for (const bad of ['V5', 'a=b', 'a:b', 'a'.repeat(33), '', 5])
			expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'tag-model', model, tag: bad }))).status).toBe(400);
		for (const bad of ['models/x', '/models/x/', 'models//x/', 'models/../x/', 'a'.repeat(1101) + '/', null])
			expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'rename-model', model: bad, name: 'x' }))).status).toBe(400);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'rename-model', model, name: 'a'.repeat(81) }))).status).toBe(400);
		expect(sent(fetchFn)).toHaveLength(4);
	});

	it('sets and clears an order results with set-order-results, refusing more than 256 KiB of UTF-8 or no text (Windlet.Ui#271)', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c-1', correlationId: 'c-1' }) });
		const order = '0f8fad5b-d9cb-469f-a165-70867728950e';
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-order-results', order, markdown: '# Found\n' }))).status).toBe(201);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-order-results', order, markdown: '' }))).status).toBe(201);
		expect(sent(fetchFn)[0]).toMatchObject({ type: 'SetOrderResults', dataschema: 'set-order-results/1.0', data: { TenantId: ME, Order: order, Markdown: '# Found\n' } });
		expect(sent(fetchFn)[1]?.data).toMatchObject({ Markdown: '' });
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-order-results', order, markdown: 'é'.repeat(128 * 1024 + 1) }))).status).toBe(400);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-order-results', order, markdown: 'a\uD800b' }))).status).toBe(400);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-order-results', order }))).status).toBe(400);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-order-results', order: 'not an order', markdown: 'x' }))).status).toBe(400);
		expect(sent(fetchFn)).toHaveLength(2);
	});

	it.each([
		['until', { action: 'set-expiry', key: 'k', until: 'soon' }],
		['until', { action: 'set-expiry', key: 'k', until: '2020-01-01T00:00:00Z' }],
		['until', { action: 'set-expiry', key: 'k' }],
		['key', { action: 'set-expiry', key: 'orders/x/', until: 'deleted' }],
		['not both', { action: 'set-expiry', key: 'k', order: '0f8fad5b-d9cb-469f-a165-70867728950e', until: 'deleted' }],
		['order', { action: 'set-expiry', order: 'a/b', until: 'deleted' }],
		['key', { action: 'delete-objects', key: 'orders/x/' }],
		['key', { action: 'delete-objects', key: '' }],
		['key', { action: 'delete-objects' }],
		['order', { action: 'forget-job-output', order: 'a/b' }],
		['key', { action: 'request-upload', key: '/abs', bytes: 1 }],
		['key', { action: 'request-upload', key: 'orders/x', bytes: 1 }],
		['key', { action: 'request-upload', key: `orders/${RESULTS_ORDER}/results.md`, bytes: 1 }],
		['key', { action: 'request-upload', key: `orders/${RESULTS_ORDER}/peft/adapter_config.json`, bytes: 1 }],
		['bytes', { action: 'request-upload', key: `orders/${RESULTS_ORDER}/peft/results.md`, bytes: 256 * 1024 + 1 }],
		['key', { action: 'set-expiry', key: `orders/${RESULTS_ORDER}/peft/results.md`, until: 'deleted' }],
		['bytes', { action: 'request-upload', key: 'k', bytes: 0 }],
		['bytes', { action: 'request-upload', key: 'k', bytes: 1024 ** 3 + 1 }],
		['bytes', { action: 'request-upload', key: 'k', bytes: 1.5 }],
		['upload', { action: 'complete-upload', upload: '' }],
		['upload', { action: 'complete-upload', upload: 'a/b' }]
	])('refuses a bad %s, naming it, and sends nothing', async (field, body) => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {});
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), body));
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toContain(field);
		expect(sent(fetchFn)).toEqual([]);
	});

	it('in MOCK_MODE keeps an upload once its bytes arrived at its size, and places an order on it that prints training lines', async () => {
		env.MOCK_MODE = 'true';
		const asked = (await (await sendAccountCommand(postFor(asFetch(servingApi(API, ME)), { action: 'request-upload', key: 'shakespeare.txt', bytes: 5 }))).json()) as { answer: { upload: string; single: { url: string } } };
		expect(asked.answer.single.url).toBe(`/accounts/${ME}/playground/upload/${asked.answer.upload}`);
		const early = await sendAccountCommand(postFor(asFetch(servingApi(API, ME)), { action: 'complete-upload', upload: asked.answer.upload }));
		expect(early.status).toBe(400);
		expect(mockReceiveUpload(asked.answer.upload, 5)).toBe(true);
		expect((await sendAccountCommand(postFor(asFetch(servingApi(API, ME)), { action: 'complete-upload', upload: asked.answer.upload }))).status).toBe(201);
		expect(mockStorage().objects.map((o) => [o.key, o.bytes])).toEqual([['shakespeare.txt', 5]]);
		const placed = (await (await sendAccountCommand(postFor(asFetch(servingApi(API, ME)), TRAIN))).json()) as { correlationId: string };
		expect(mockOverview().orders.find((o) => o.order === placed.correlationId)?.phase).toBe('running');
		expect(mockJobLogs(placed.correlationId, { after: -1, fromEnd: false, limit: 10 })?.lines[0]?.text).toMatch(/^windlet-training\/1 /);
	});

	it('in MOCK_MODE refuses an upload whose bytes are not its size, and an order reading a key not stored', async () => {
		env.MOCK_MODE = 'true';
		const asked = (await (await sendAccountCommand(postFor(asFetch(servingApi(API, ME)), { action: 'request-upload', key: 'k.txt', bytes: 5 }))).json()) as { answer: { upload: string } };
		mockReceiveUpload(asked.answer.upload, 4);
		expect((await sendAccountCommand(postFor(asFetch(servingApi(API, ME)), { action: 'complete-upload', upload: asked.answer.upload }))).status).toBe(400);
		const res = await sendAccountCommand(postFor(asFetch(servingApi(API, ME)), TRAIN));
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toContain('Inputs');
	});
});

describe("the account page's commands", () => {
	it('mints the agent key with generate-api-key, the label cleaned and capped, and passes the answer through as served', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, KEY_MINTED) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'mint-key', label: `  laptop\u0007 agent ${'x'.repeat(100)}` }));
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual(KEY_MINTED);
		const [command] = sent(fetchFn);
		expect(command).toMatchObject({ type: 'GenerateApiKey', dataschema: 'generate-api-key/1.0', data: { TenantId: ME } });
		expect(command?.data.Label).toHaveLength(80);
		expect(String(command?.data.Label)).toMatch(/^laptop agent x+$/);
		expect(Object.keys(command?.data ?? {}).sort()).toEqual(['Label', 'TenantId']);
		expect(authorisation(fetchFn)).toEqual(['Bearer jwt-1']);
	});

	it('mints without a label when none or only blanks are given', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, KEY_MINTED) });
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'mint-key' }))).status).toBe(201);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'mint-key', label: '   ' }))).status).toBe(201);
		for (const command of sent(fetchFn)) expect(command.data).toEqual({ TenantId: ME });
	});

	it('revokes the key it names with revoke-api-key and answers only the acceptance', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { ...KEY_REVOKED, answer: KEY_MINTED.answer }) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'revoke-key', keyId: 'default', label: 'not sent', node: 'not-sent' }));
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual(KEY_REVOKED);
		expect(sent(fetchFn)).toEqual([expect.objectContaining({ type: 'RevokeApiKey', dataschema: 'revoke-api-key/1.0', data: { TenantId: ME, KeyId: 'default' } })]);
	});

	it('refuses a revoke that names no key, and sends nothing', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {});
		for (const keyId of [undefined, '', 'not a key', 7]) {
			const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'revoke-key', keyId }));
			expect(res.status).toBe(400);
		}
		expect(sent(fetchFn)).toEqual([]);
	});

	it("registers a node with register-node under a fresh id, and passes the node's key through as served", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, NODE_REGISTERED) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'register-node', node: 'lab-a' }));
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual(NODE_REGISTERED);
		await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'register-node', node: 'lab-a' }));
		const [first, second] = sent(fetchFn);
		expect(first).toMatchObject({ type: 'RegisterNode', dataschema: 'register-node/1.0', data: { TenantId: ME, Name: 'lab-a' } });
		expect(Object.keys(first?.data ?? {}).sort()).toEqual(['CorrelationId', 'Name', 'TenantId']);
		expect(first?.data.CorrelationId).toMatch(UUID);
		expect(second?.data.CorrelationId).not.toBe(first?.data.CorrelationId);
	});

	it("asks for a machine's startup script with onboard-node, its address the public one a machine can reach", async () => {
		const internal = 'http://windlet-api.windlet.svc.cluster.local:8080';
		env.WINDLET_API_URL = internal;
		env.SITE_URL = 'https://windlet.io/';
		const startup_script = `#!/bin/sh\r\ncat <<E\r\nWINDLET_URL=${internal}\r\nWINDLET_ACCOUNT=${ME}\r\nE\r\n`;
		const fetchFn = servingApi(internal, ME, { [`${internal}/api/best/tenants/${ME}/commands`]: () => answer(201, { id: 'c', correlationId: 'c', answer: { node: 'lab-a', account: ME, expires_at: '2026-11-09T12:00:00Z', startup_script, note: 'once' } }) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'onboard-node', node: 'lab-a' }));
		expect(res.status).toBe(201);
		const body = (await res.json()) as { answer: { startup_script: string } };
		expect(body.answer.startup_script).toContain('WINDLET_URL=https://windlet.io\r\n');
		expect(body.answer.startup_script).not.toContain(internal);
		const first = fetchFn.mock.calls.filter(([url]) => String(url).endsWith('/commands')).map(([, init]) => JSON.parse((init as RequestInit).body as string) as { data: Record<string, unknown> })[0];
		expect(first).toMatchObject({ type: 'OnboardNode', dataschema: 'onboard-node/1.0', data: { TenantId: ME, Name: 'lab-a' } });
		expect(Object.keys(first?.data ?? {}).sort()).toEqual(['Name', 'TenantId']);
	});

	it('says so when onboard-node answers no script', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { id: 'c', correlationId: 'c', answer: { node: 'lab-a' } }) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'onboard-node', node: 'lab-a' }));
		expect(res.status).toBe(502);
		expect(((await res.json()) as { error: string }).error).toMatch(/startup script/);
	});

	it("gives the key's URLs on the platform's public origin when the API is reached inside the cluster", async () => {
		const internal = 'http://windlet-api.windlet.svc.cluster.local:8080';
		env.WINDLET_API_URL = internal;
		env.SITE_URL = 'https://windlet.io/';
		const servedInside = JSON.parse(JSON.stringify(NODE_REGISTERED).replaceAll(API, internal)) as typeof NODE_REGISTERED;
		const fetchFn = servingApi(internal, ME, { [`${internal}/api/best/tenants/${ME}/commands`]: () => answer(201, servedInside) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'register-node', node: 'lab-a' }));
		expect(res.status).toBe(201);
		const body = (await res.json()) as typeof NODE_REGISTERED;
		expect(body.answer.endpoint).toBe(`https://windlet.io/api/best/tenants/${ME}`);
		expect(body.answer.http.commands).toBe(`https://windlet.io/api/best/tenants/${ME}/commands`);
		expect(JSON.stringify(body)).not.toContain(internal);
		expect(body.answer.access_token).toBe(NODE_REGISTERED.answer.access_token);
	});

	it("leaves the key's URLs as the API served them when no public origin is configured, never on the placeholder site", async () => {
		const internal = 'http://windlet-api.windlet.svc.cluster.local:8080';
		env.WINDLET_API_URL = internal;
		const servedInside = JSON.parse(JSON.stringify(NODE_REGISTERED).replaceAll(API, internal)) as typeof NODE_REGISTERED;
		const fetchFn = servingApi(internal, ME, { [`${internal}/api/best/tenants/${ME}/commands`]: () => answer(201, servedInside) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'register-node', node: 'lab-a' }));
		expect(res.status).toBe(201);
		expect(((await res.json()) as typeof NODE_REGISTERED).answer).toEqual(servedInside.answer);
	});

	it("revokes a node's key with revoke-node-key naming the node, and answers only the acceptance", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, KEY_REVOKED) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'revoke-node-key', node: 'lab-a' }));
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual(KEY_REVOKED);
		expect(sent(fetchFn)).toEqual([expect.objectContaining({ type: 'RevokeNodeKey', dataschema: 'revoke-node-key/1.0', data: { TenantId: ME, Node: 'lab-a' } })]);
	});

	it("sets the person's own model key with its trimmed line, and clears it", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, SETTING_SET) });
		const set = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-model-key', key: '  test-not-a-real-key-1234\r\n', node: 'not-sent' }));
		const clear = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'clear-model-key' }));
		expect([set.status, clear.status]).toEqual([201, 201]);
		expect(sent(fetchFn)).toEqual([
			expect.objectContaining({ type: 'SetModelProviderKey', dataschema: 'set-model-provider-key/1.0', data: { TenantId: ME, Provider: 'openai', ProviderKey: 'test-not-a-real-key-1234' } }),
			expect.objectContaining({ type: 'ClearModelProviderKey', dataschema: 'clear-model-provider-key/1.0', data: { TenantId: ME, Provider: 'openai' } })
		]);
	});

	it('closes the account with close-account, with the reason trimmed or with none, the account left to the route', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, { ...KEY_REVOKED, answer: KEY_MINTED.answer }) });
		const bare = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'close-account', node: 'not-sent' }));
		const blank = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'close-account', reason: '   ' }));
		const reasoned = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'close-account', reason: `  moving\u0007 on ${' '.repeat(200)}` }));
		const longest = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'close-account', reason: 'x'.repeat(200) }));
		expect([bare.status, blank.status, reasoned.status, longest.status]).toEqual([201, 201, 201, 201]);
		expect(await bare.json()).toEqual(KEY_REVOKED);
		expect(sent(fetchFn)).toEqual([
			expect.objectContaining({ type: 'CloseAccount', dataschema: 'close-account/1.0', data: {} }),
			expect.objectContaining({ type: 'CloseAccount', dataschema: 'close-account/1.0', data: {} }),
			expect.objectContaining({ type: 'CloseAccount', dataschema: 'close-account/1.0', data: { Reason: 'moving on' } }),
			expect.objectContaining({ type: 'CloseAccount', dataschema: 'close-account/1.0', data: { Reason: 'x'.repeat(200) } })
		]);
		expect(authorisation(fetchFn)).toEqual(Array(4).fill('Bearer jwt-1'));
	});

	it('refuses in words a reason past 200 characters or one that is not text, and sends nothing', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {});
		for (const reason of ['x'.repeat(201), 7, ['why'], 'half a pair \ud800']) {
			const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'close-account', reason }));
			expect(res.status).toBe(400);
			expect(((await res.json()) as { error: string }).error).not.toBe('');
		}
		const long = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'close-account', reason: 'x'.repeat(201) }));
		expect(((await long.json()) as { error: string }).error).toMatch(/at most 200 characters/);
		expect(sent(fetchFn)).toEqual([]);
	});

	it("refuses a close on a workspace's route, which is not the person's own account, and sends nothing", async () => {
		env.WINDLET_API_URL = API;
		const workspace = '00000000-0000-4000-8000-000000000002';
		const fetchFn = servingApi(API, workspace, {});
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'close-account' }, { accountId: workspace }));
		expect(res.status).toBe(403);
		expect(await res.json()).toEqual({ error: 'This is not your account.' });
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'close-account' }, { isAuthenticated: false }))).status).toBe(401);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('refuses what is not one line, and neither answer nor log says a model key back when the API refuses it', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(400, { error: { code: 'REFUSED', message: 'ProviderKey test-not-a-real-key-1234 is wrong' } }) });
		const refused = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-model-key', key: 'two words' }));
		expect(refused.status).toBe(400);
		expect(await refused.text()).not.toContain('two words');
		expect(sent(fetchFn)).toEqual([]);

		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const failed = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-model-key', key: 'test-not-a-real-key-1234' }));
		expect(failed.status).toBe(502);
		expect(await failed.text()).not.toContain('test-not-a-real-key-1234');
		expect(JSON.stringify(logged.mock.calls)).not.toContain('test-not-a-real-key-1234');
	});

	it('sends a message to the people who run Windlet with submit-feedback, its id, words, page, context and trail, on the account named by the session', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, SETTING_SET) });
		const id = 'a1b2c3d4-0000-4000-8000-000000000001';
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'submit-feedback', feedbackId: id, message: '  first line\nsecond line\u0007 ', page: `/accounts/${ME}/bill`, context: { theme: 'dark' }, trail: ['09:30:05 mint-key'], node: 'not-sent' }));
		expect(res.status).toBe(201);
		expect(sent(fetchFn)).toEqual([
			expect.objectContaining({
				type: 'SubmitFeedback',
				dataschema: 'submit-feedback/1.0',
				data: { FeedbackId: id, TenantId: ME, Message: 'first line\nsecond line', Page: `/accounts/${ME}/bill`, Context: { theme: 'dark' }, Trail: ['09:30:05 mint-key'] }
			})
		]);
	});

	it('drops what a message carries that it cannot use, and never loses the words for it', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, SETTING_SET) });
		const id = 'a1b2c3d4-0000-4000-8000-000000000002';
		const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`key${i}`, 'v'.repeat(400)]));
		const lines = Array.from({ length: 30 }, (_, i) => `line ${i}`);
		await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'submit-feedback', feedbackId: id, message: 'hello', page: '/bill?signed=secret', context: { ...many, 'not a key': 'x', number: 3 }, trail: [...lines, 7] }));
		await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'submit-feedback', feedbackId: id, message: 'hello', page: 7, context: 'nope', trail: 'nope' }));
		const [bounded, bare] = sent(fetchFn).map((c) => c.data as { Page?: string; Context?: Record<string, string>; Trail?: string[] });
		expect(bounded?.Page).toBeUndefined();
		expect(Object.keys(bounded?.Context ?? {})).toHaveLength(24);
		expect(Object.values(bounded?.Context ?? {}).every((v) => v.length === 300)).toBe(true);
		expect(bounded?.Trail).toEqual(lines.slice(-20));
		expect(bare).toEqual({ FeedbackId: id, TenantId: ME, Message: 'hello' });
	});

	it('refuses a message with no id or no words, or too many, and sends nothing', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {});
		const id = 'a1b2c3d4-0000-4000-8000-000000000003';
		for (const body of [
			{ action: 'submit-feedback', message: 'hello' },
			{ action: 'submit-feedback', feedbackId: 'not-a-uuid', message: 'hello' },
			{ action: 'submit-feedback', feedbackId: id },
			{ action: 'submit-feedback', feedbackId: id, message: ' \u0000 ' },
			{ action: 'submit-feedback', feedbackId: id, message: 'x'.repeat(4001) }
		]) {
			expect((await sendAccountCommand(postFor(asFetch(fetchFn), body))).status).toBe(400);
		}
		expect(sent(fetchFn)).toEqual([]);
	});

	it("sets one of the account's settings with set-setting, naming it and its value, and answers only the acceptance", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, SETTING_SET) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-setting', name: 'node.upgrades', value: 'automatic', node: 'not-sent' }));
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual(SETTING_SET);
		expect(sent(fetchFn)).toEqual([
			expect.objectContaining({ type: 'SetSetting', dataschema: 'set-setting/1.0', data: { TenantId: ME, Name: 'node.upgrades', Value: 'automatic' } })
		]);
		expect(authorisation(fetchFn)).toEqual(['Bearer jwt-1']);
	});

	it("sets one of a node's settings with set-node-setting, naming the node, the setting and its value in the setting's unit", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, SETTING_SET) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-node-setting', node: 'lab-a', name: 'image_bound_bytes', value: 34359738368 }));
		expect(res.status).toBe(201);
		expect(await res.json()).toEqual(SETTING_SET);
		expect(sent(fetchFn)).toEqual([
			expect.objectContaining({ type: 'SetNodeSetting', dataschema: 'set-node-setting/1.0', data: { TenantId: ME, Node: 'lab-a', Name: 'image_bound_bytes', Value: 34359738368 } })
		]);
		expect(authorisation(fetchFn)).toEqual(['Bearer jwt-1']);
	});

	it("sends a null Value to put a node's setting back to the machine's own, and 0 as 0", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, SETTING_SET) });
		await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-node-setting', node: 'lab-a', name: 'busy', value: null }));
		await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-node-setting', node: 'lab-a', name: 'busy', value: 0 }));
		const [back, off] = sent(fetchFn);
		expect(back?.data).toEqual({ TenantId: ME, Node: 'lab-a', Name: 'busy', Value: null });
		expect(off?.data).toEqual({ TenantId: ME, Node: 'lab-a', Name: 'busy', Value: 0 });
	});

	it.each([
		[{ action: 'set-node-setting', name: 'busy', value: 1 }],
		[{ action: 'set-node-setting', node: 'Lab A', name: 'busy', value: 1 }],
		[{ action: 'set-node-setting', node: 'lab-a', value: 1 }],
		[{ action: 'set-node-setting', node: 'lab-a', name: 'Busy Now', value: 1 }],
		[{ action: 'set-node-setting', node: 'lab-a', name: 'x'.repeat(65), value: 1 }],
		[{ action: 'set-node-setting', node: 'lab-a', name: 'busy' }],
		[{ action: 'set-node-setting', node: 'lab-a', name: 'busy', value: '1' }],
		[{ action: 'set-node-setting', node: 'lab-a', name: 'busy', value: 1.5 }],
		[{ action: 'set-node-setting', node: 'lab-a', name: 'busy', value: -1 }],
		[{ action: 'set-node-setting', node: 'lab-a', name: 'busy', value: 2 ** 53 }]
	])('refuses %j before sending anything', async (body) => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, SETTING_SET) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), body));
		expect(res.status).toBe(400);
		expect(sent(fetchFn)).toEqual([]);
	});

	it("shows the API's own words when it refuses a node's setting", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const words = "Value: job_memory_bytes takes 1073741824 to 1125899906842624 bytes, or null to put it back to the machine's own.";
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(400, { error: { code: 'VALIDATION_FAILED', message: words } }) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-node-setting', node: 'lab-a', name: 'job_memory_bytes', value: 1 }));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: words });
	});

	it('answers the acceptance in mock mode without asking the API', async () => {
		env.MOCK_MODE = 'true';
		const res = await sendAccountCommand(postFor(asFetch(vi.fn()), { action: 'set-node-setting', node: MOCK_NODE, name: 'busy', value: 1 }, { accountId: MOCK_ACCOUNT_ID }));
		expect(res.status).toBe(201);
	});

	it("sends a setting's value cleaned of controls and spaces, as every text the page sends", async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, SETTING_SET) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-setting', name: 'node.upgrades', value: '  auto\u0000matic\u0007 ' }));
		expect(res.status).toBe(201);
		expect(sent(fetchFn)).toEqual([expect.objectContaining({ data: { TenantId: ME, Name: 'node.upgrades', Value: 'automatic' } })]);
	});

	it("passes the API's refusal of a value through in its own words", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(400, NOT_A_VALUE) });
		const res = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'set-setting', name: 'node.upgrades', value: 'sometimes' }));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: NOT_A_VALUE.error.message });
	});

	it('sets the mock account\'s setting in mock mode, refusing a value it does not take, and reads it back as set by the account', async () => {
		env.MOCK_MODE = 'true';
		expect(mockAccount(MOCK_ACCOUNT_ID).settings?.[0]).toMatchObject({ name: 'node.upgrades', value: 'manual', is_default: true, set_by: null });
		const refused = await sendAccountCommand(postFor(asFetch(vi.fn()), { action: 'set-setting', name: 'node.upgrades', value: 'sometimes' }, { accountId: MOCK_ACCOUNT_ID }));
		expect(refused.status).toBe(400);
		const set = await sendAccountCommand(postFor(asFetch(vi.fn()), { action: 'set-setting', name: 'node.upgrades', value: 'automatic' }, { accountId: MOCK_ACCOUNT_ID }));
		expect(set.status).toBe(201);
		expect(mockAccount(MOCK_ACCOUNT_ID).settings?.[0]).toMatchObject({ value: 'automatic', is_default: false });
	});

	it('never sends a command with a field it refuses', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, KEY_MINTED) });
		const refused = [
			{ action: 'run-job' },
			{ action: 'approve' },
			{},
			{ action: 'mint-key', label: 7 },
			{ action: 'mint-key', label: 'half a pair \ud800' },
			{ action: 'register-node' },
			{ action: 'register-node', node: 'Lab-A' },
			{ action: 'onboard-node', node: 'Lab-A' },
			{ action: 'onboard-node' },
			{ action: 'register-node', node: '-lab' },
			{ action: 'register-node', node: 'lab a' },
			{ action: 'register-node', node: 'x'.repeat(65) },
			{ action: 'register-node', node: 42 },
			{ action: 'revoke-node-key' },
			{ action: 'revoke-node-key', node: 'lab_a' },
			{ action: 'set-setting' },
			{ action: 'set-setting', name: 'node.upgrades' },
			{ action: 'set-setting', name: 'node.upgrades', value: '   ' },
			{ action: 'set-setting', name: 'node.upgrades', value: ' \u0000\u0001 ' },
			{ action: 'set-setting', name: 'node.upgrades', value: 'half a pair \ud800' },
			{ action: 'set-setting', name: 'node.upgrades', value: 'x'.repeat(257) },
			{ action: 'set-setting', name: 'Node Upgrades', value: 'automatic' },
			{ action: 'set-setting', name: 'node..upgrades', value: 'automatic' },
			{ action: 'set-setting', name: 7, value: 'automatic' },
			'not json',
			[]
		];
		for (const body of refused) expect((await sendAccountCommand(postFor(asFetch(fetchFn), body))).status).toBe(400);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'mint-key' }, { isAuthenticated: false }))).status).toBe(401);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'mint-key' }, { accountId: 'not an id' }))).status).toBe(404);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it("passes the API's own words through when it refuses", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		let refusal = answer(400, SIMULATED_NODE_NAME);
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => refusal });
		const simulated = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'register-node', node: 'windlet-sim' }));
		expect(simulated.status).toBe(400);
		expect(await simulated.json()).toEqual({ error: SIMULATED_NODE_NAME.error.message });
		refusal = answer(400, NO_SUCH_NODE);
		const missing = await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'revoke-node-key', node: 'lab-z' }));
		expect(missing.status).toBe(400);
		expect(await missing.json()).toEqual({ error: NO_SUCH_NODE.error.message });
	});

	it('answers 502 when a mint or a registration comes back without its key', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, KEY_REVOKED) });
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'mint-key' }))).status).toBe(502);
		expect((await sendAccountCommand(postFor(asFetch(fetchFn), { action: 'register-node', node: 'lab-a' }))).status).toBe(502);
	});

	it('never logs a key it is answered', async () => {
		env.WINDLET_API_URL = API;
		const logged = [vi.spyOn(console, 'log'), vi.spyOn(console, 'info'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'error'), vi.spyOn(console, 'debug')];
		for (const spy of logged) spy.mockImplementation(() => {});
		const minted = servingApi(API, ME, { [COMMANDS]: () => answer(201, KEY_MINTED) });
		await sendAccountCommand(postFor(asFetch(minted), { action: 'mint-key', label: 'laptop agent' }));
		const registered = servingApi(API, ME, { [COMMANDS]: () => answer(201, NODE_REGISTERED) });
		await sendAccountCommand(postFor(asFetch(registered), { action: 'register-node', node: 'lab-a' }));
		const garbled = servingApi(API, ME, { [COMMANDS]: () => new Response(`{"answer":{"access_token":${KEY_MINTED.answer.access_token}}}`, { status: 201 }) });
		expect((await sendAccountCommand(postFor(asFetch(garbled), { action: 'mint-key' }))).status).toBe(502);
		const lines = JSON.stringify(logged.flatMap((spy) => spy.mock.calls));
		expect(lines).not.toContain(KEY_MINTED.answer.access_token.slice(0, 6));
		expect(lines).not.toContain(NODE_REGISTERED.answer.access_token);
	});
});

describe("the account page's commands in MOCK_MODE", () => {
	const agentKeys = () => mockAccount(MOCK_ACCOUNT_ID).keys.filter((k) => k.kind === 'agent');
	const nodeKeys = () => mockAccount(MOCK_ACCOUNT_ID).keys.filter((k) => k.kind === 'node');
	const send = (body: unknown) => sendAccountCommand(postFor(vi.fn(), body, { accountId: MOCK_ACCOUNT_ID }));

	it('minting answers a clearly fake key with the mock surface and gives the agent key its label', async () => {
		env.MOCK_MODE = 'true';
		const res = await send({ action: 'mint-key', label: 'laptop agent' });
		expect(res.status).toBe(201);
		const body = (await res.json()) as typeof KEY_MINTED;
		expect(body.id).toMatch(UUID);
		expect(body.answer).toMatchObject({ token_type: 'apikey', tenant_id: MOCK_ACCOUNT_ID, label: 'laptop agent', auth_header: 'X-Api-Key' });
		expect(body.answer.access_token).toMatch(/^mock-agent-key-/);
		expect(body.answer.http.commands).toBe(`https://windlet.example/api/best/tenants/${MOCK_ACCOUNT_ID}/commands`);
		expect(agentKeys()).toEqual([{ id: 'default', label: 'laptop agent', kind: 'agent', created_at: expect.any(String), last_used_at: null }]);
	});

	it("revoking drops the agent key, and minting without a label names it as the API does", async () => {
		env.MOCK_MODE = 'true';
		expect(agentKeys()).toHaveLength(1);
		expect((await send({ action: 'revoke-key', keyId: 'default' })).status).toBe(201);
		expect(agentKeys()).toEqual([]);
		expect((await send({ action: 'revoke-key', keyId: 'default' })).status).toBe(201);
		await send({ action: 'mint-key' });
		expect(agentKeys().map((k) => k.label)).toEqual(['account page']);
	});

	it('closing answers as accepted and changes nothing', async () => {
		env.MOCK_MODE = 'true';
		const before = JSON.stringify(mockAccount(MOCK_ACCOUNT_ID, 0));
		const res = await send({ action: 'close-account', reason: 'trying it' });
		expect(res.status).toBe(201);
		const body = (await res.json()) as { id: string; correlationId: string };
		expect(body.id).toMatch(UUID);
		expect(body).toEqual({ id: body.id, correlationId: body.id });
		expect(JSON.stringify(mockAccount(MOCK_ACCOUNT_ID, 0))).toBe(before);
	});

	it('refuses onboard-node in words, having no machine to claim it', async () => {
		env.MOCK_MODE = 'true';
		const res = await send({ action: 'onboard-node', node: 'lab-a' });
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toMatch(/mock mode/);
	});

	it("registering adds a node that has not been heard, with a key, to the account, the nodes and the overview's machines", async () => {
		env.MOCK_MODE = 'true';
		const res = await send({ action: 'register-node', node: 'lab-a' });
		expect(res.status).toBe(201);
		const body = (await res.json()) as typeof NODE_REGISTERED;
		expect(body.answer).toMatchObject({ node: 'lab-a', tenant_id: MOCK_ACCOUNT_ID, token_type: 'apikey' });
		expect(body.answer.access_token).toMatch(/^mock-node-key-/);
		expect(nodeKeys().map((k) => k.node)).toEqual([MOCK_NODE, 'lab-a']);
		const added = mockNodes().nodes.find((n) => n.name === 'lab-a');
		expect(added).toEqual({ name: 'lab-a', state: 'registered', status: 'open', driver: null, registered_at: expect.any(String), observed_at: null, devices: [] });
		expect(mockNodes().nodes.map((n) => n.name)).toEqual([MOCK_NODE, 'lab-a', MOCK_RETIRED_NODE]);
		expect(mockOverview().nodes.map((n) => n.name)).toEqual([MOCK_NODE, 'lab-a', MOCK_RETIRED_NODE]);
		expect(mockNodeDetail('lab-a')).toEqual({ node: added, workloads: [] });
	});

	it("revoking a node's key keeps the node listed, and registering its name again gives it a new key", async () => {
		env.MOCK_MODE = 'true';
		const before = nodeKeys().find((k) => k.node === MOCK_NODE);
		expect((await send({ action: 'revoke-node-key', node: MOCK_NODE })).status).toBe(201);
		expect(nodeKeys().map((k) => k.node)).toEqual([]);
		expect(mockNodes().nodes.map((n) => n.name)).toEqual([MOCK_NODE, MOCK_RETIRED_NODE]);
		const first = (await (await send({ action: 'register-node', node: MOCK_NODE })).json()) as typeof NODE_REGISTERED;
		const second = (await (await send({ action: 'register-node', node: MOCK_NODE })).json()) as typeof NODE_REGISTERED;
		expect(second.answer.access_token).not.toBe(first.answer.access_token);
		const after = nodeKeys();
		expect(after.map((k) => k.node)).toEqual([MOCK_NODE]);
		expect(after[0]?.last_used_at).toBeNull();
		expect(after[0]?.created_at).not.toBe(before?.created_at);
		expect(mockNodes().nodes.map((n) => n.name)).toEqual([MOCK_NODE, MOCK_RETIRED_NODE]);
	});

	it("refuses as the API does the platform's own name and a node the account does not have", async () => {
		env.MOCK_MODE = 'true';
		const simulated = await send({ action: 'register-node', node: 'windlet-sim' });
		expect(simulated.status).toBe(400);
		expect(await simulated.json()).toEqual({ error: SIMULATED_NODE_NAME.error.message });
		const missing = await send({ action: 'revoke-node-key', node: 'lab-z' });
		expect(missing.status).toBe(400);
		expect(await missing.json()).toEqual({ error: NO_SUCH_NODE.error.message });
		expect(mockNodes().nodes.map((n) => n.name)).toEqual([MOCK_NODE, MOCK_RETIRED_NODE]);
	});
});
