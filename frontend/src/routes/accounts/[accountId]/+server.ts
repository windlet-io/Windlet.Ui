import type { RequestHandler } from './$types';
import type { AccountOverview } from '#lib/apiTypes.js';
import { emptyUsage } from '#lib/server/empty.js';
import { mockOverview } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<AccountOverview>(event, {
		path: (accountId) => `/accounts/${accountId}`,
		mock: () => mockOverview(),
		anonymous: { orders: [], nodes: [], usage: emptyUsage() }
	});
