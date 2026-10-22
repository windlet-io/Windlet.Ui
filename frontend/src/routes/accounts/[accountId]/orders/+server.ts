import type { RequestHandler } from './$types';
import type { AccountOrders } from '#lib/apiTypes.js';
import { mockOrders } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<AccountOrders>(event, {
		path: (accountId) => `/accounts/${accountId}/orders`,
		mock: () => mockOrders(),
		anonymous: { orders: [] }
	});
