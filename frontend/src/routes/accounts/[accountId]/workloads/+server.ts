import type { RequestHandler } from './$types';
import type { AccountWorkloads } from '#lib/apiTypes.js';
import { mockWorkloads } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<AccountWorkloads>(event, {
		path: (accountId) => `/accounts/${accountId}/workloads`,
		mock: () => mockWorkloads(),
		anonymous: { workloads: [] }
	});
