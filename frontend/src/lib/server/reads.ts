import type { RequestEvent } from '@sveltejs/kit';
import type { AccountNodes, AccountOrders, AccountOverview, AccountView, AccountWorkloads, NodeDetail, Usage } from '#lib/apiTypes.js';
import { isNodeName } from '#lib/ids.js';
import { emptyUsage } from './empty';
import { mockAccount, mockBill, mockNodeDetail, mockNodes, mockOrders, mockOverview, mockWorkloads } from './mockData';
import { ACCOUNT_BOUND, proxyQueries, proxyRead } from './proxy';
import { json } from './utils';

export function readOverview(event: RequestEvent): Promise<Response> {
	return proxyQueries<AccountOverview>(event, {
		read: async (run) => {
			const [orders, nodes, usage] = await Promise.all([run<AccountOrders>('get-orders'), run<AccountNodes>('get-nodes'), run<Usage>('get-usage')]);
			return { orders: orders.orders, nodes: nodes.nodes, usage };
		},
		mock: () => mockOverview(),
		anonymous: { orders: [], nodes: [], usage: emptyUsage() }
	});
}

export function readOrders(event: RequestEvent): Promise<Response> {
	return proxyRead<AccountOrders>(event, { query: 'get-orders', mock: () => mockOrders(), anonymous: { orders: [] } });
}

export function readWorkloads(event: RequestEvent): Promise<Response> {
	return proxyRead<AccountWorkloads>(event, { query: 'get-workloads', mock: () => mockWorkloads(), anonymous: { workloads: [] } });
}

export function readBill(event: RequestEvent): Promise<Response> {
	const search = event.url.searchParams;
	return proxyRead<Usage>(event, {
		query: 'get-usage',
		params: { from: search.get('from') ?? undefined, to: search.get('to') ?? undefined },
		mock: () => mockBill(),
		anonymous: emptyUsage()
	});
}

export function readNodes(event: RequestEvent): Promise<Response> {
	return proxyRead<AccountNodes>(event, { query: 'get-nodes', mock: () => mockNodes(), anonymous: { nodes: [] } });
}

export async function readNode(event: RequestEvent): Promise<Response> {
	const name = event.params.id;
	if (!isNodeName(name)) return json({ error: 'Not found.' }, 404);
	return proxyRead<NodeDetail>(event, { query: 'get-node', params: { node: name }, mock: () => mockNodeDetail(name), anonymous: ACCOUNT_BOUND });
}

export function readAccount(event: RequestEvent): Promise<Response> {
	return proxyRead<AccountView>(event, { query: 'get-account', mock: (accountId) => mockAccount(accountId), anonymous: ACCOUNT_BOUND });
}
