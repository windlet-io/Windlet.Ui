import type { RequestHandler } from './$types';
import type { Usage } from '#lib/apiTypes.js';
import { emptyUsage } from '#lib/server/empty.js';
import { mockSpend } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<Usage>(event, {
		path: (tenantId) => `/tenants/${tenantId}/client/spend`,
		mock: () => mockSpend(),
		anonymous: emptyUsage()
	});
