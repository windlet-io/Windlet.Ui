import type { RequestHandler } from './$types';
import type { AccountNodes } from '#lib/apiTypes.js';
import { mockNodes } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<AccountNodes>(event, {
		path: (accountId) => `/accounts/${accountId}/nodes`,
		mock: () => mockNodes(),
		anonymous: { nodes: [] }
	});
