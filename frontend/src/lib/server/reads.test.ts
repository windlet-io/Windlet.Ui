import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { menuWithin, readAccount, readBill, readCash, readSupport, readJob, readJobLogs, readJobOutput, readJobTraining, readModels, readNode, readOrderResults, readTrainingRuns, readNodes, readObjectUrl, readOverview, readPlayground, readStorage } from './reads';
import { forgetSurfaces } from './surface';
import { GET_ACCOUNT, GET_JOB_LOGS, GET_JOB_STATS, GET_MENU, GET_NODE, GET_NODE_SETTINGS, GET_NODES, GET_ORDERS, GET_SETTINGS, GET_USAGE } from './testAnswers';
import { answer, asFetch, servingApi } from './testApi';

const env = vi.hoisted(() => ({ MOCK_MODE: '', WINDLET_API_URL: '' }));

vi.mock('$app/env/private', () => ({
	get MOCK_MODE() {
		return env.MOCK_MODE;
	},
	get WINDLET_API_URL() {
		return env.WINDLET_API_URL;
	},
	SITE_URL: '',
	BEST_ENDPOINT: '',
	HANKO_API_URL: ''
}));

const ME = '00000000-0000-4000-8000-000000000001';
const API = 'http://localhost:5180';
const QUERIES = `${API}/api/best/tenants/${ME}/queries`;

function eventFor(fetchFn: typeof fetch, path = '', params: Record<string, string> = {}): RequestEvent {
	const url = new URL(`https://windlet.example/accounts/${ME}${path}`);
	return {
		params: { accountId: ME, ...params },
		locals: { isAuthenticated: true, accountId: ME, userEmail: '' },
		url,
		fetch: fetchFn,
		cookies: { get: () => 'jwt-1' },
		request: new Request(url)
	} as unknown as RequestEvent;
}

const asked = (fetchFn: ReturnType<typeof servingApi>) => fetchFn.mock.calls.map(([url]) => url).filter((url) => url.startsWith(QUERIES));

afterEach(() => {
	forgetSurfaces();
	env.MOCK_MODE = '';
	env.WINDLET_API_URL = '';
	vi.restoreAllMocks();
});

const RESULTS = 'orders/57a2f42c-0000-4000-8000-000000000001/peft/results.md';

describe("the overview's menu", () => {
	it('gives up on a menu that does not answer within its wait, and says a refused one could not be read', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(await menuWithin(new Promise(() => {}), 20)).toEqual({ menu: null, unavailable: true });
		expect(await menuWithin(Promise.reject(new Error('refused')), 1000)).toEqual({ menu: null, unavailable: true });
		expect(logged).toHaveBeenCalledWith('[reads] get-menu: refused');
		expect(await menuWithin(Promise.resolve(GET_MENU), 1000)).toEqual({ menu: GET_MENU, unavailable: false });
		logged.mockRestore();
	});
});

describe('the account reads', () => {
	it('read what the account has to spend from get-cash, and say so when it is signed out', async () => {
		env.WINDLET_API_URL = API;
		const cash = { currency: 'EUR', balance: 8_160_000, available: 8_160_000, changed_at: '2026-11-02T10:00:00Z' };
		const fetchFn = servingApi(API, ME, { [`${QUERIES}/get-cash`]: () => answer(200, cash) });
		expect(await (await readCash(eventFor(asFetch(fetchFn), '/cash'))).json()).toEqual(cash);

		const anonymous = eventFor(asFetch(fetchFn), '/cash');
		anonymous.locals.isAuthenticated = false;
		expect((await readCash(anonymous)).status).toBe(401);
	});

	it('read the conversation with the people who run Windlet from get-support-thread, and say so when signed out', async () => {
		env.WINDLET_API_URL = API;
		const thread = { messages: [{ id: 'm-1', author: 'support', message: 'Looking now', page: null, at: '2026-11-02T10:00:00Z' }], last_message_at: '2026-11-02T10:00:00Z', last_author: 'support' };
		const fetchFn = servingApi(API, ME, { [`${QUERIES}/get-support-thread`]: () => answer(200, thread) });
		expect(await (await readSupport(eventFor(asFetch(fetchFn), '/support'))).json()).toEqual(thread);

		const anonymous = eventFor(asFetch(fetchFn), '/support');
		anonymous.locals.isAuthenticated = false;
		expect((await readSupport(anonymous)).status).toBe(401);
	});

	it('compose the overview from get-orders and get-templates, asked together, with its own menu, the workspace members and the nodes beside them, and never ask for usage', async () => {
		env.WINDLET_API_URL = API;
		const release: (() => void)[] = [];
		const held = (body: unknown) => () =>
			new Promise<Response>((resolve) => {
				release.push(() => resolve(answer(200, body)));
				if (release.length === 2) release.forEach((r) => r());
			});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-orders`]: held(GET_ORDERS),
			[`${QUERIES}/get-templates`]: held({ templates: [{ name: 'hello' }] }),
			[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU),
			[`${QUERIES}/list-workspace-members`]: () => answer(200, { members: [{ member_id: ME, email: 'me@example.test', role: 'owner', joined_at: null }] }),
			[`${QUERIES}/get-nodes`]: () => answer(200, { nodes: [{ name: 'node-a1' }] })
		});
		const res = await readOverview(eventFor(asFetch(fetchFn)));
		expect(await res.json()).toEqual({ orders: GET_ORDERS.orders, menu: GET_MENU, menuUnavailable: false, templates: [{ name: 'hello' }], members: [{ member_id: ME, email: 'me@example.test', role: 'owner', joined_at: null }], nodes: [{ name: 'node-a1' }], nodesUnavailable: false });
		expect(asked(fetchFn).sort()).toEqual([`${QUERIES}/get-menu`, `${QUERIES}/get-nodes`, `${QUERIES}/get-orders`, `${QUERIES}/get-templates`, `${QUERIES}/list-workspace-members`]);
	});

	it('serve the overview when get-nodes is refused, saying the machines could not be read rather than that there are none', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-orders`]: () => answer(200, GET_ORDERS),
			[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU),
			[`${QUERIES}/get-nodes`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } })
		});
		const res = await readOverview(eventFor(asFetch(fetchFn)));
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ orders: GET_ORDERS.orders, menu: GET_MENU, nodes: [], nodesUnavailable: true });
	});

	it('serve the overview when the menu cannot be read, saying so', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-orders`]: () => answer(200, GET_ORDERS),
			[`${QUERIES}/get-menu`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } })
		});
		const res = await readOverview(eventFor(asFetch(fetchFn)));
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ orders: GET_ORDERS.orders, menu: null, menuUnavailable: true });
	});

	it('serve the overview with no members when list-workspace-members is refused, the orders still shown', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-orders`]: () => answer(200, GET_ORDERS),
			[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU),
			[`${QUERIES}/list-workspace-members`]: () => answer(403, { error: { code: 'FORBIDDEN', message: 'Not a workspace member.' } })
		});
		const res = await readOverview(eventFor(asFetch(fetchFn)));
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ orders: GET_ORDERS.orders, members: [] });
	});

	it('answer a signed-out visitor with the empty overview, members included', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {});
		const anonymous = eventFor(asFetch(fetchFn));
		anonymous.locals.isAuthenticated = false;
		const res = await readOverview(anonymous);
		expect(await res.json()).toEqual({ orders: [], menu: null, menuUnavailable: false, templates: [], members: [], nodes: [] });
		expect(asked(fetchFn)).toEqual([]);
	});

	it('refuse the whole overview when get-orders is refused', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-orders`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } })
		});
		expect((await readOverview(eventFor(asFetch(fetchFn)))).status).toBe(502);
	});

	it('serve the Playground its templates, the storage it may not upload again and the menu of the own cards', async () => {
		env.WINDLET_API_URL = API;
		const storage = { objects: [{ key: 'shakespeare.txt', bytes: 1115394, stored_at: '2026-11-10T19:52:52Z' }], used_bytes: 1, open_uploads_bytes: 0, quota_bytes: 2, over_quota: false, next: null };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [{ name: 'couch' }] }),
			[`${QUERIES}/get-storage?limit=1000`]: () => answer(200, storage),
			[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU)
		});
		expect(await (await readPlayground(eventFor(asFetch(fetchFn), '/playground'))).json()).toEqual({ templates: [{ name: 'couch' }], storage, menu: GET_MENU, menuUnavailable: false, runs: [], runsShort: null });
	});

	it("serve the Storage page get-storage, outputs and all, and one object's download by its key (Windlet.Ui#215)", async () => {
		env.WINDLET_API_URL = API;
		const storage = { objects: [], used_bytes: 4096, open_uploads_bytes: 0, quota_bytes: 2 ** 30, over_quota: false, next: null, outputs: [{ order: 'o-1', bytes: 4096 }] };
		const url = { key: 'models/checkpoint.pt', bytes: 3, url: 'https://store.test/x', expires_at: '2026-11-24T00:00:00Z' };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-storage?limit=1000`]: () => answer(200, storage),
			[`${QUERIES}/get-object-url?key=models%2Fcheckpoint.pt`]: () => answer(200, url),
			[`${QUERIES}/get-object-url?key=${encodeURIComponent(RESULTS)}`]: () => answer(200, { ...url, key: RESULTS })
		});
		expect(await (await readStorage(eventFor(asFetch(fetchFn), '/storage'))).json()).toEqual(storage);
		const under = servingApi(API, ME, { [`${QUERIES}/get-storage?limit=1000&prefix=data%2F`]: () => answer(200, storage), [`${QUERIES}/get-storage?limit=1000`]: () => answer(200, storage) });
		await readStorage(eventFor(asFetch(under), '/storage?under=data%2F'));
		await readStorage(eventFor(asFetch(under), '/storage?under=orders%2Fo-1%2F'));
		expect(asked(under), 'the files an order read are asked by their prefix, so one past the first thousand is found (Windlet.Ui#235); never an order output').toEqual([`${QUERIES}/get-storage?limit=1000&prefix=data%2F`, `${QUERIES}/get-storage?limit=1000`]);
		expect(await (await readObjectUrl(eventFor(asFetch(fetchFn), '/storage?key=models%2Fcheckpoint.pt'))).json()).toEqual(url);
		expect((await readObjectUrl(eventFor(asFetch(fetchFn), '/storage?key=orders%2Fo-1%2F'))).status, 'never an order output by its key').toBe(404);
		expect((await readObjectUrl(eventFor(asFetch(fetchFn), `/storage?key=${encodeURIComponent(RESULTS)}`))).status, "a model's results.md is the account's own").toBe(200);
	});

	it("serve the Playground the earlier runs a template continues: get-storage asked for its resume_file and get-orders, the runs whose output holds it (Windlet.Ui#210)", async () => {
		env.WINDLET_API_URL = API;
		const run = '3f2a0c1e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
		const old = '6c1f4e2a-8b3d-4c5e-9f70-1a2b3c4d5e6f';
		const couch = { name: 'couch', title: 'Train', description: 'Trains.', image: 'gpt', args: ['--max-steps', '5000'], deadline_seconds: 7200, contract: '1.0', resume: ['--resume', '{dir}'], resume_file: 'last.pt', arguments: [{ flag: '--max-steps' }] };
		const ended = { job: null, cloud: 'c', size: null, phase: 'ended', attempt: 1, queued_at: '2026-11-25T14:00:00Z', started_at: '2026-11-25T14:01:00Z', ended_at: '2026-11-25T14:10:00Z', outcome: 'finished', reason: null, deadline_seconds: 7200, receipt: null, output_state: 'stored' };
		const storage = {
			objects: [],
			used_bytes: 1,
			open_uploads_bytes: 0,
			quota_bytes: 2,
			over_quota: false,
			next: null,
			outputs: [
				{ order: run, bytes: 9, files: [{ path: 'last.pt', bytes: 9 }], files_truncated: false },
				{ order: old, bytes: 3, files: [], files_truncated: false }
			]
		};
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [couch] }),
			[`${QUERIES}/get-storage?limit=1000&files_named=last.pt`]: () => answer(200, storage),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [{ ...ended, order: run }, { ...ended, order: old }] }),
			[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU)
		});
		expect(await (await readPlayground(eventFor(asFetch(fetchFn), '/playground'))).json()).toMatchObject({ runs: [{ order: run, ended_at: '2026-11-25T14:10:00Z', outcome: 'finished', files: ['last.pt'] }] });
	});

	it('serve the Playground no earlier run, and say so, when get-orders is refused, the templates and storage still served', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const couch = { name: 'couch', contract: '1.0', resume: ['--resume', '{dir}'], resume_file: 'last.pt' };
		const storage = { objects: [], used_bytes: 1, open_uploads_bytes: 0, quota_bytes: 2, over_quota: false, next: null, outputs: [] };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [couch] }),
			[`${QUERIES}/get-storage?limit=1000&files_named=last.pt`]: () => answer(200, storage),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } }),
			[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU)
		});
		expect(await (await readPlayground(eventFor(asFetch(fetchFn), '/playground'))).json()).toMatchObject({ templates: [couch], storage, runs: [], runsShort: 'unread' });
	});

	it('serve the Playground no earlier run, and say they were not read, when get-storage is refused with a template that resumes', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const couch = { name: 'couch', contract: '1.0', resume: ['--resume', '{dir}'], resume_file: 'last.pt' };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [couch] }),
			[`${QUERIES}/get-storage?limit=1000&files_named=last.pt`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } }),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [] }),
			[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU)
		});
		expect(await (await readPlayground(eventFor(asFetch(fetchFn), '/playground'))).json()).toMatchObject({ runs: [], runsShort: 'unread' });
	});

	it("serve the Playground its earlier runs as not all listed, not as cut at the newest, when a run's files were cut", async () => {
		env.WINDLET_API_URL = API;
		const run = '3f2a0c1e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
		const couch = { name: 'couch', contract: '1.0', resume: ['--resume', '{dir}'], resume_file: 'last.pt' };
		const ended = { job: null, cloud: 'c', size: null, phase: 'ended', attempt: 1, queued_at: null, started_at: null, ended_at: '2026-11-25T14:10:00Z', outcome: 'finished', reason: null, deadline_seconds: 7200, receipt: null, output_state: 'stored' };
		const storage = { objects: [], used_bytes: 1, open_uploads_bytes: 0, quota_bytes: 2, over_quota: false, next: null, outputs: [{ order: run, bytes: 9, files: [], files_truncated: true }] };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [couch] }),
			[`${QUERIES}/get-storage?limit=1000&files_named=last.pt`]: () => answer(200, storage),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [{ ...ended, order: run }] }),
			[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU)
		});
		expect(await (await readPlayground(eventFor(asFetch(fetchFn), '/playground'))).json()).toMatchObject({ runs: [], runsShort: 'unlisted' });
	});

	it("serve the Playground its earlier runs as whole when the objects go on past the page, since next pages the objects and not the outputs", async () => {
		env.WINDLET_API_URL = API;
		const run = '3f2a0c1e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
		const couch = { name: 'couch', contract: '1.0', resume: ['--resume', '{dir}'], resume_file: 'last.pt' };
		const ended = { job: null, cloud: 'c', size: null, phase: 'ended', attempt: 1, queued_at: null, started_at: null, ended_at: '2026-11-25T14:10:00Z', outcome: 'finished', reason: null, deadline_seconds: 7200, receipt: null, output_state: 'stored' };
		const storage = { objects: [], used_bytes: 1, open_uploads_bytes: 0, quota_bytes: 2, over_quota: false, next: 'z.txt', outputs: [{ order: run, bytes: 9, files: [{ path: 'last.pt', bytes: 9 }], files_truncated: false }] };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [couch] }),
			[`${QUERIES}/get-storage?limit=1000&files_named=last.pt`]: () => answer(200, storage),
			[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [{ ...ended, order: run }] }),
			[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU)
		});
		expect(await (await readPlayground(eventFor(asFetch(fetchFn), '/playground'))).json()).toMatchObject({ runs: [{ order: run }] });
	});

	it('serve the Playground its earlier runs as cut at the newest when get-orders answers as many orders as it was asked for, or the file names are cut', async () => {
		env.WINDLET_API_URL = API;
		const couch = (file: string) => ({ name: `t-${file}`, contract: '1.0', resume: ['--resume', '{dir}'], resume_file: file });
		const running = (i: number) => ({ order: `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`, phase: 'running', output_state: 'none' });
		const read = async (templates: unknown[], files: string, orders: number) => {
			const storage = { objects: [], used_bytes: 1, open_uploads_bytes: 0, quota_bytes: 2, over_quota: false, next: null, outputs: [] };
			const fetchFn = servingApi(API, ME, {
				[`${QUERIES}/get-templates`]: () => answer(200, { templates }),
				[`${QUERIES}/get-storage?limit=1000&files_named=${encodeURIComponent(files)}`]: () => answer(200, storage),
				[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: Array.from({ length: orders }, (_, i) => running(i)) }),
				[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU)
			});
			return ((await (await readPlayground(eventFor(asFetch(fetchFn), '/playground'))).json()) as { runsShort: string | null }).runsShort;
		};
		expect(await read([couch('last.pt')], 'last.pt', 200)).toBe('newest');
		expect(await read([couch('last.pt')], 'last.pt', 199)).toBeNull();
		const many = Array.from({ length: 17 }, (_, i) => `m${String(i).padStart(2, '0')}.pt`);
		expect(await read(many.map(couch), many.slice(0, 16).join(','), 0)).toBe('newest');
	});

	it('serve the Playground its earlier runs as cut when get-storage lists as many outputs as it was asked for', async () => {
		env.WINDLET_API_URL = API;
		const couch = { name: 'couch', contract: '1.0', resume: ['--resume', '{dir}'], resume_file: 'last.pt' };
		const outputsOf = (n: number) => Array.from({ length: n }, (_, i) => ({ order: `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`, bytes: 1, files: [], files_truncated: false }));
		const read = async (n: number) => {
			const storage = { objects: [], used_bytes: 1, open_uploads_bytes: 0, quota_bytes: 2, over_quota: false, next: null, outputs: outputsOf(n) };
			const fetchFn = servingApi(API, ME, {
				[`${QUERIES}/get-templates`]: () => answer(200, { templates: [couch] }),
				[`${QUERIES}/get-storage?limit=1000&files_named=last.pt`]: () => answer(200, storage),
				[`${QUERIES}/get-orders?limit=200`]: () => answer(200, { orders: [] }),
				[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU)
			});
			return (await (await readPlayground(eventFor(asFetch(fetchFn), '/playground'))).json()) as { runsShort: string | null };
		};
		expect(await read(1000)).toMatchObject({ runsShort: 'newest' });
		expect(await read(999)).toMatchObject({ runsShort: null });
	});

	it('serve the Playground with no storage when get-storage is refused, so every file is sent again', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [] }),
			[`${QUERIES}/get-menu`]: () => answer(200, GET_MENU)
		});
		expect(await (await readPlayground(eventFor(asFetch(fetchFn), '/playground'))).json()).toMatchObject({ storage: null, menu: GET_MENU });
	});

	it('serve the Playground saying the menu is unavailable when get-menu fails, rather than that no card is on', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, { templates: [] }),
			[`${QUERIES}/get-menu`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } })
		});
		expect(await (await readPlayground(eventFor(asFetch(fetchFn), '/playground'))).json()).toMatchObject({ menu: null, menuUnavailable: true });
	});

	it('run each page its query by name', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-nodes`]: () => answer(200, GET_NODES),
			[`${QUERIES}/get-account`]: () => answer(200, GET_ACCOUNT),
			[`${QUERIES}/get-settings`]: () => answer(200, GET_SETTINGS),
			[`${QUERIES}/get-usage`]: () => answer(200, GET_USAGE)
		});
		expect(await (await readNodes(eventFor(asFetch(fetchFn)))).json()).toEqual(GET_NODES);
		expect(await (await readAccount(eventFor(asFetch(fetchFn)))).json()).toEqual({ ...GET_ACCOUNT, settings: GET_SETTINGS.settings, model_keys: null });
		expect(await (await readBill(eventFor(asFetch(fetchFn), '/bill'))).json()).toEqual(GET_USAGE);
	});

	it('serve the account page with its settings unread, never refused, when get-settings does not answer', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-account`]: () => answer(200, GET_ACCOUNT),
			[`${QUERIES}/get-settings`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } })
		});
		const res = await readAccount(eventFor(asFetch(fetchFn)));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ...GET_ACCOUNT, settings: null, model_keys: null });
		expect(asked(fetchFn).sort()).toEqual([`${QUERIES}/get-account`, `${QUERIES}/get-model-keys`, `${QUERIES}/get-settings`]);
	});

	it('serve the account page with whether a model key is held, and no key', async () => {
		env.WINDLET_API_URL = API;
		const keys = [{ provider: 'openai', configured: true, key_hint: '1234', set_at: '2026-11-02T10:00:00Z' }];
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-account`]: () => answer(200, GET_ACCOUNT),
			[`${QUERIES}/get-settings`]: () => answer(200, GET_SETTINGS),
			[`${QUERIES}/get-model-keys`]: () => answer(200, { keys })
		});
		expect(await (await readAccount(eventFor(asFetch(fetchFn)))).json()).toEqual({ ...GET_ACCOUNT, settings: GET_SETTINGS.settings, model_keys: keys });
	});

	it("pass the bill's window through from the page's own query string", async () => {
		env.WINDLET_API_URL = API;
		const window = `${QUERIES}/get-usage?from=2026-10-23T00%3A00%3A00Z&to=2026-10-23T12%3A00%3A00Z`;
		const fetchFn = servingApi(API, ME, { [window]: () => answer(200, GET_USAGE) });
		const res = await readBill(eventFor(asFetch(fetchFn), '/bill?from=2026-10-23T00:00:00Z&to=2026-10-23T12:00:00Z&other=x'));
		expect(res.status).toBe(200);
		expect(asked(fetchFn)).toEqual([window]);
	});

	it('pass the node by name, and refuse a name that is not one without asking', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-node?node=fake-node-1`]: () => answer(200, GET_NODE),
			[`${QUERIES}/get-node-settings?node=fake-node-1`]: () => answer(200, GET_NODE_SETTINGS),
			[`${QUERIES}/get-node?node=node-b9`]: () => answer(404, { error: { code: 'NODE_NOT_FOUND', message: "No node 'node-b9' on this account." } }),
			[`${QUERIES}/get-node-settings?node=node-b9`]: () => answer(404, { error: { code: 'NODE_NOT_FOUND', message: "No node 'node-b9' on this account." } })
		});
		expect(await (await readNode(eventFor(asFetch(fetchFn), '/nodes/fake-node-1', { id: 'fake-node-1' }))).json()).toEqual({ ...GET_NODE, settings: GET_NODE_SETTINGS });
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect((await readNode(eventFor(asFetch(fetchFn), '/nodes/node-b9', { id: 'node-b9' }))).status).toBe(404);
		expect((await readNode(eventFor(asFetch(fetchFn), '/nodes/x', { id: '../x' }))).status).toBe(404);
		expect(asked(fetchFn).sort()).toEqual([`${QUERIES}/get-node-settings?node=fake-node-1`, `${QUERIES}/get-node-settings?node=node-b9`, `${QUERIES}/get-node?node=fake-node-1`, `${QUERIES}/get-node?node=node-b9`].sort());
	});

	it('serve the node with its settings unread, never refused, when get-node-settings does not answer, and leave a trace of why', async () => {
		env.WINDLET_API_URL = API;
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-node?node=fake-node-1`]: () => answer(200, GET_NODE),
			[`${QUERIES}/get-node-settings?node=fake-node-1`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } })
		});
		const res = await readNode(eventFor(asFetch(fetchFn), '/nodes/fake-node-1', { id: 'fake-node-1' }));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ...GET_NODE, settings: null });
		expect(logged.mock.calls.flat().join(' ')).toContain('get-node-settings did not answer');
	});

	it("read an order's stats and its logs by the order, the logs' page passed on as get-job-logs takes it", async () => {
		env.WINDLET_API_URL = API;
		const order = GET_JOB_STATS.order.order;
		const page = `${QUERIES}/get-job-logs?order=${order}&after=1&from=start&limit=500&wait_seconds=20`;
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-job-stats?order=${order}`]: () => answer(200, GET_JOB_STATS),
			[page]: () => answer(200, GET_JOB_LOGS)
		});
		expect(await (await readJob(eventFor(asFetch(fetchFn), `/orders/${order}`, { order }))).json()).toEqual(GET_JOB_STATS);
		expect(await (await readJobLogs(eventFor(asFetch(fetchFn), `/orders/${order}/logs?after=1&wait=20`, { order }))).json()).toEqual(GET_JOB_LOGS);
		expect(asked(fetchFn)).toEqual([`${QUERIES}/get-job-stats?order=${order}`, `${QUERIES}/get-templates`, page]);
	});

	it("lay over an order's stats what its template says its training lines measure, found by the order's image, and nothing when no template of that image names any (Windlet.Ui#241)", async () => {
		env.WINDLET_API_URL = API;
		const order = GET_JOB_STATS.order.order;
		const image = 'registry.windlet.io/playground/fine-tune@sha256:' + 'a'.repeat(64);
		const measures = [{ name: 'val_exact', title: 'Answers exactly right', description: 'The share it answers exactly.', better: 'higher' }];
		const template = { name: 'fine-tune', title: 'Fine-tune', description: 'Teaches.', image, args: ['--steps', '200'], deadline_seconds: 14400 };
		const serving = (templates: unknown[]) =>
			servingApi(API, ME, {
				[`${QUERIES}/get-job-stats?order=${order}`]: () => answer(200, { ...GET_JOB_STATS, order: { ...GET_JOB_STATS.order, image } }),
				[`${QUERIES}/get-templates`]: () => answer(200, { templates })
			});
		const read = async (templates: unknown[]) => (await (await readJob(eventFor(asFetch(serving(templates)), `/orders/${order}`, { order }))).json()) as { measures?: unknown };
		expect((await read([{ ...template, image: 'busybox', measures }, { ...template, measures }])).measures).toEqual(measures);
		expect(await read([{ ...template, measures: [] }, { ...template, image: 'busybox', measures }])).not.toHaveProperty('measures');
	});

	it('lay what a queued order waits for from get-order over its stats, which never tell it, and ask get-order only while it is queued (Windlet.Ui#153)', async () => {
		env.WINDLET_API_URL = API;
		const order = GET_JOB_STATS.order.order;
		const queued = { ...GET_JOB_STATS, order: { ...GET_JOB_STATS.order, phase: 'queued', started_at: null, ended_at: null, outcome: null, waits_for: null } };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-job-stats?order=${order}`]: () => answer(200, queued),
			[`${QUERIES}/get-order?order=${order}`]: () => answer(200, { order: { ...queued.order, waits_for: ['port'] } })
		});
		expect(await (await readJob(eventFor(asFetch(fetchFn), `/orders/${order}`, { order }))).json()).toEqual({ ...queued, order: { ...queued.order, waits_for: ['port'] } });
		expect(asked(fetchFn)).toEqual([`${QUERIES}/get-job-stats?order=${order}`, `${QUERIES}/get-templates`, `${QUERIES}/get-order?order=${order}`]);
	});

	it('serve a queued order its stats, saying nothing of what it waits for, when get-order does not answer, and log why', async () => {
		env.WINDLET_API_URL = API;
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const order = GET_JOB_STATS.order.order;
		const queued = { ...GET_JOB_STATS, order: { ...GET_JOB_STATS.order, phase: 'queued', started_at: null, ended_at: null, outcome: null } };
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-job-stats?order=${order}`]: () => answer(200, queued),
			[`${QUERIES}/get-order?order=${order}`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } })
		});
		const res = await readJob(eventFor(asFetch(fetchFn), `/orders/${order}`, { order }));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ...queued, order: { ...queued.order, waits_for: null } });
		expect(logged.mock.calls.some(([line]) => String(line).includes('get-order did not answer'))).toBe(true);
	});

	it("hold a follow of an order's logs open for its wait and ten seconds more before it gives up", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.useFakeTimers();
		try {
			const order = GET_JOB_STATS.order.order;
			const page = `${QUERIES}/get-job-logs?order=${order}&after=1&from=start&limit=500&wait_seconds=20`;
			let aborted = false;
			const fetchFn: ReturnType<typeof servingApi> = servingApi(API, ME, {
				[page]: () => {
					const signal = (fetchFn.mock.calls.at(-1)?.[1] as RequestInit | undefined)?.signal;
					return new Promise<Response>((_, reject) =>
						signal?.addEventListener('abort', () => {
							aborted = true;
							reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
						})
					);
				}
			});
			const read = readJobLogs(eventFor(asFetch(fetchFn), `/orders/${order}/logs?after=1&wait=20`, { order }));
			await vi.advanceTimersByTimeAsync(29_000);
			expect(aborted).toBe(false);
			await vi.advanceTimersByTimeAsync(1_000);
			expect(aborted).toBe(true);
			expect((await read).status).toBe(502);
		} finally {
			vi.useRealTimers();
		}
	});

	it("read an order's kept training by the order, after and limit passed on and nothing else", async () => {
		env.WINDLET_API_URL = API;
		const order = GET_JOB_STATS.order.order;
		const page = `${QUERIES}/get-job-training?order=${order}&after=4&limit=2000`;
		const fetchFn = servingApi(API, ME, { [page]: () => answer(200, GET_JOB_LOGS) });
		expect(await (await readJobTraining(eventFor(asFetch(fetchFn), `/orders/${order}/training?after=4&limit=2000&wait=20&from=end`, { order }))).json()).toEqual(GET_JOB_LOGS);
		expect(asked(fetchFn)).toEqual([page]);
		expect((await readJobTraining(eventFor(asFetch(fetchFn), '/orders/x/training', { order: '../x' }))).status).toBe(404);
		expect((await readJobTraining(eventFor(asFetch(fetchFn), '/orders/o-1/training?after=-2', { order: 'o-1' }))).status).toBe(400);
		expect(asked(fetchFn)).toEqual([page]);
	});

	it("read one file of an order's output by its path alone, and refuse a path out of bounds without asking", async () => {
		env.WINDLET_API_URL = API;
		const order = GET_JOB_STATS.order.order;
		const one = `${QUERIES}/get-job-output?order=${order}&path=run%2Flosses.json`;
		const file = { order, state: 'stored', bytes: 10240, files: [], files_truncated: false, reason: null, archive: 'output.tar', url: 'https://store.test/o', file: { path: 'run/losses.json', bytes: 5, range: '512-516' } };
		const fetchFn = servingApi(API, ME, { [one]: () => answer(200, file) });
		expect(await (await readJobOutput(eventFor(asFetch(fetchFn), `/orders/${order}/output?path=run%2Flosses.json`, { order }))).json()).toEqual(file);
		expect(asked(fetchFn)).toEqual([one]);
		expect((await readJobOutput(eventFor(asFetch(fetchFn), `/orders/${order}/output?path=`, { order }))).status).toBe(400);
		expect((await readJobOutput(eventFor(asFetch(fetchFn), `/orders/${order}/output?path=${'m'.repeat(257)}`, { order }))).status).toBe(400);
		expect(asked(fetchFn)).toEqual([one]);
	});

	it("read an order's results by the order alone, and refuse an id that is not one without asking (Windlet.Ui#271)", async () => {
		env.WINDLET_API_URL = API;
		const order = GET_JOB_STATS.order.order;
		const ask = `${QUERIES}/get-order-results?order=${order}`;
		const results = { order, source: 'run', markdown: '# Found', set_at: null, unread: null };
		const fetchFn = servingApi(API, ME, { [ask]: () => answer(200, results) });
		expect(await (await readOrderResults(eventFor(asFetch(fetchFn), `/orders/${order}/results?x=1`, { order }))).json()).toEqual(results);
		expect(asked(fetchFn)).toEqual([ask]);
		expect((await readOrderResults(eventFor(asFetch(fetchFn), '/orders/x/results', { order: '../x' }))).status).toBe(404);
		expect(asked(fetchFn)).toEqual([ask]);
	});

	it("read the account's models a page at a time by tag, and a model's results by its prefix, refusing a bad tag or prefix without asking (Windlet.Ui#276)", async () => {
		env.WINDLET_API_URL = API;
		const list = `${QUERIES}/get-models?limit=50&tag=v5`;
		const page = `${QUERIES}/get-models?limit=50&after=2026-12-10T10%3A00%3A00Z%7Cmodels%2Fx%2F`;
		const one = `${QUERIES}/get-model-results?model=models%2Fx%2F`;
		const models = { models: [], next: null, tags: [], cut: false };
		const results = { model: 'models/x/', source: 'upload', markdown: '# 70%', set_at: null, unread: null };
		const fetchFn = servingApi(API, ME, { [list]: () => answer(200, models), [page]: () => answer(200, models), [one]: () => answer(200, results) });
		expect(await (await readModels(eventFor(asFetch(fetchFn), '/models?tag=v5'))).json()).toEqual(models);
		expect((await readModels(eventFor(asFetch(fetchFn), `/models?after=${encodeURIComponent('2026-12-10T10:00:00Z|models/x/')}`))).status).toBe(200);
		expect(await (await readModels(eventFor(asFetch(fetchFn), `/models?model=${encodeURIComponent('models/x/')}`))).json()).toEqual(results);
		expect(asked(fetchFn)).toEqual([list, page, one]);
		for (const bad of ['tag=V5', 'tag=a%3Db', 'after=', `after=${'a'.repeat(1201)}`, 'model=models%2Fx', 'model=..%2F'])
			expect((await readModels(eventFor(asFetch(fetchFn), `/models?${bad}`))).status).toBe(400);
		expect(asked(fetchFn)).toEqual([list, page, one]);
	});

	it('refuse an order id that is not one, or a logs page out of bounds, without asking', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME);
		expect((await readJob(eventFor(asFetch(fetchFn), '/orders/x', { order: '../x' }))).status).toBe(404);
		expect((await readJobLogs(eventFor(asFetch(fetchFn), '/orders/x/logs', { order: '../x' }))).status).toBe(404);
		expect((await readJobLogs(eventFor(asFetch(fetchFn), '/orders/o-1/logs?wait=60', { order: 'o-1' }))).status).toBe(400);
		expect(asked(fetchFn)).toEqual([]);
	});

	it("answer an order of another account as the API does, not found", async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-job-stats?order=o-9`]: () => answer(404, { error: { code: 'ORDER_NOT_FOUND', message: 'No order o-9 on this account.' } })
		});
		expect((await readJob(eventFor(asFetch(fetchFn), '/orders/o-9', { order: 'o-9' }))).status).toBe(404);
	});

	it('answer from the fixtures in MOCK_MODE without discovery', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		for (const read of [readOverview, readNodes, readAccount, readBill]) expect((await read(eventFor(fetchFn))).status).toBe(200);
		expect((await readNode(eventFor(fetchFn, '/nodes/node-a1', { id: 'node-a1' }))).status).toBe(200);
		expect((await readJob(eventFor(fetchFn, '/orders/o-0904', { order: 'o-0904' }))).status).toBe(200);
		expect((await readJobLogs(eventFor(fetchFn, '/orders/o-0904/logs?from=end', { order: 'o-0904' }))).status).toBe(200);
		expect((await readJob(eventFor(fetchFn, '/orders/o-9999', { order: 'o-9999' }))).status).toBe(404);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('read the newest runs of each training template apart, with its title and measures, and say so when signed out or refused', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const measures = [{ name: 'val_loss', title: 'Held-back error', description: 'd', better: 'lower' }];
		const templates = { templates: [{ name: 'hello', title: 'Hello' }, { name: 'couch', title: 'Train', measures }, { name: 'planted-bugs', title: 'Fine-tune', measures }], servers: [{ image: 'r/windlet/chat:2' }], scorers: [{ image: 'r/windlet/score:1' }] };
		const couch = `${QUERIES}/get-training-runs?template=couch&limit=20`;
		const bugs = `${QUERIES}/get-training-runs?template=planted-bugs&limit=20`;
		const orders = `${QUERIES}/get-orders?limit=500`;
		const own = `${QUERIES}/get-training-runs?orders=${encodeURIComponent('o-3,o-6')}`;
		let ordersRefused = false;
		let refused = false;
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-templates`]: () => answer(200, templates),
			[orders]: () => (ordersRefused ? answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } }) : answer(200, { orders: [{ order: 'o-3', image: 'r/team/own:1', outcome: 'finished', args: ['--epochs', '1'] }, { order: 'o-4', image: 'r/windlet/chat:1', outcome: 'stopped' }, { order: 'o-5', image: 'r/windlet/score:1', outcome: 'finished' }, { order: 'o-6', image: 'busybox:1.37', outcome: 'finished' }] })),
			[own]: () => answer(200, { runs: [{ order: 'o-3', template: null, name: 'Order o-3', points: [{ step: 0, values: {} }] }, { order: 'o-6', template: null, name: 'Order o-6', points: [] }] }),
			[couch]: () => answer(200, { runs: [{ order: 'o-1', template: 'couch' }] }),
			[bugs]: () => (refused ? answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } }) : answer(200, { runs: [{ order: 'o-2', template: 'planted-bugs' }] }))
		});
		expect(await (await readTrainingRuns(eventFor(asFetch(fetchFn), '/playground/runs'))).json()).toEqual({
			runs: [
				{ order: 'o-1', template: 'couch' },
				{ order: 'o-2', template: 'planted-bugs' },
				{ order: 'o-3', template: 'own:r/team/own', name: '--epochs 1', points: [{ step: 0, values: {} }] }
			],
			templates: [
				{ name: 'couch', title: 'Train', measures },
				{ name: 'planted-bugs', title: 'Fine-tune', measures },
				{ name: 'own:r/team/own', title: 'own', measures: [] }
			],
			incomplete: false
		});
		expect(asked(fetchFn).sort(), 'a model server or a scorer image is no own image, and one with no training line is left out').toEqual([`${QUERIES}/get-orders?limit=500`, `${QUERIES}/get-templates`, own, couch, bugs].sort());

		ordersRefused = true;
		const partial = (await (await readTrainingRuns(eventFor(asFetch(fetchFn), '/playground/runs'))).json()) as { runs: unknown[]; incomplete: boolean };
		expect([partial.runs.length, partial.incomplete], 'the template runs still shown, and that the rest could not be read').toEqual([2, true]);
		ordersRefused = false;
		const served = (ordersAnswer: unknown, ownAnswer?: () => Response) =>
			asFetch(
				servingApi(API, ME, {
					[`${QUERIES}/get-templates`]: () => answer(200, templates),
					[orders]: () => answer(200, ordersAnswer),
					[`${QUERIES}/get-training-runs?orders=o-3`]: ownAnswer ?? (() => answer(200, { runs: [] })),
					[couch]: () => answer(200, { runs: [{ order: 'o-1', template: 'couch' }] }),
					[bugs]: () => answer(200, { runs: [] })
				})
			);
		const fullPage = (await (await readTrainingRuns(eventFor(served({ orders: Array.from({ length: 500 }, (_, i) => ({ order: `p-${i}`, image: 'r/team/own:1', outcome: null })) }), '/playground/runs'))).json()) as { incomplete: boolean };
		expect(fullPage.incomplete, 'a full page of orders may hide older runs').toBe(true);
		const batchRefused = (await (await readTrainingRuns(eventFor(served({ orders: [{ order: 'o-3', image: 'r/team/own:1', outcome: 'finished' }] }, () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } })), '/playground/runs'))).json()) as { runs: unknown[]; incomplete: boolean };
		expect([batchRefused.runs.length, batchRefused.incomplete], 'a refused own read keeps the template runs and says so').toEqual([1, true]);

		refused = true;
		expect((await readTrainingRuns(eventFor(asFetch(fetchFn), '/playground/runs'))).status).toBe(502);

		const anonymous = eventFor(asFetch(fetchFn), '/playground/runs');
		anonymous.locals.isAuthenticated = false;
		expect((await readTrainingRuns(anonymous)).status).toBe(401);

		env.MOCK_MODE = 'true';
		expect(await (await readTrainingRuns(eventFor(asFetch(fetchFn), '/playground/runs'))).json()).toEqual({ runs: [], templates: [] });
	});
});
