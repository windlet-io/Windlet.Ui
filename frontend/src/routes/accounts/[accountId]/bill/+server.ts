import type { RequestHandler } from './$types';
import type { Usage } from '#lib/apiTypes.js';
import { emptyUsage } from '#lib/server/empty.js';
import { mockBill } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<Usage>(event, {
		path: (accountId) => `/accounts/${accountId}/bill`,
		mock: () => mockBill(),
		anonymous: emptyUsage()
	});
