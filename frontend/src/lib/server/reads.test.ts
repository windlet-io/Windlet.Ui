import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readAccount, readBill, readNode, readNodes, readOrders, readOverview, readWorkloads } from './reads';
import { forgetSurfaces } from './surface';
import { GET_ACCOUNT, GET_NODE, GET_NODES, GET_ORDERS, GET_USAGE, GET_WORKLOADS } from './testAnswers';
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

describe('the account reads', () => {
	it('compose the overview from get-orders, get-nodes and get-usage, asked together', async () => {
		env.WINDLET_API_URL = API;
		const release: (() => void)[] = [];
		const held = (body: unknown) => () =>
			new Promise<Response>((resolve) => {
				release.push(() => resolve(answer(200, body)));
				if (release.length === 3) release.forEach((r) => r());
			});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-orders`]: held(GET_ORDERS),
			[`${QUERIES}/get-nodes`]: held(GET_NODES),
			[`${QUERIES}/get-usage`]: held(GET_USAGE)
		});
		const res = await readOverview(eventFor(asFetch(fetchFn)));
		expect(await res.json()).toEqual({ orders: GET_ORDERS.orders, nodes: GET_NODES.nodes, usage: GET_USAGE });
		expect(asked(fetchFn).sort()).toEqual([`${QUERIES}/get-nodes`, `${QUERIES}/get-orders`, `${QUERIES}/get-usage`]);
	});

	it('refuse the whole overview when one of its queries is refused', async () => {
		env.WINDLET_API_URL = API;
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-orders`]: () => answer(200, GET_ORDERS),
			[`${QUERIES}/get-nodes`]: () => answer(503, { error: { code: 'UNAVAILABLE', message: 'Try again.' } }),
			[`${QUERIES}/get-usage`]: () => answer(200, GET_USAGE)
		});
		expect((await readOverview(eventFor(asFetch(fetchFn)))).status).toBe(502);
	});

	it('run each page its query by name', async () => {
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, {
			[`${QUERIES}/get-orders`]: () => answer(200, GET_ORDERS),
			[`${QUERIES}/get-workloads`]: () => answer(200, GET_WORKLOADS),
			[`${QUERIES}/get-nodes`]: () => answer(200, GET_NODES),
			[`${QUERIES}/get-account`]: () => answer(200, GET_ACCOUNT),
			[`${QUERIES}/get-usage`]: () => answer(200, GET_USAGE)
		});
		expect(await (await readOrders(eventFor(asFetch(fetchFn)))).json()).toEqual(GET_ORDERS);
		expect(await (await readWorkloads(eventFor(asFetch(fetchFn)))).json()).toEqual(GET_WORKLOADS);
		expect(await (await readNodes(eventFor(asFetch(fetchFn)))).json()).toEqual(GET_NODES);
		expect(await (await readAccount(eventFor(asFetch(fetchFn)))).json()).toEqual(GET_ACCOUNT);
		expect(await (await readBill(eventFor(asFetch(fetchFn), '/bill'))).json()).toEqual(GET_USAGE);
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
			[`${QUERIES}/get-node?node=node-b9`]: () => answer(404, { error: { code: 'NODE_NOT_FOUND', message: "No node 'node-b9' on this account." } })
		});
		expect(await (await readNode(eventFor(asFetch(fetchFn), '/nodes/fake-node-1', { id: 'fake-node-1' }))).json()).toEqual(GET_NODE);
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect((await readNode(eventFor(asFetch(fetchFn), '/nodes/node-b9', { id: 'node-b9' }))).status).toBe(404);
		expect((await readNode(eventFor(asFetch(fetchFn), '/nodes/x', { id: '../x' }))).status).toBe(404);
		expect(asked(fetchFn)).toEqual([`${QUERIES}/get-node?node=fake-node-1`, `${QUERIES}/get-node?node=node-b9`]);
	});

	it('answer from the fixtures in MOCK_MODE without discovery', async () => {
		env.MOCK_MODE = 'true';
		const fetchFn = vi.fn();
		for (const read of [readOverview, readOrders, readWorkloads, readNodes, readAccount, readBill]) expect((await read(eventFor(fetchFn))).status).toBe(200);
		expect((await readNode(eventFor(fetchFn, '/nodes/node-a1', { id: 'node-a1' }))).status).toBe(200);
		expect(fetchFn).not.toHaveBeenCalled();
	});
});
