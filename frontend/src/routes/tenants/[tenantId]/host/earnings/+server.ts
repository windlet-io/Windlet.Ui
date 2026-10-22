import type { RequestHandler } from './$types';
import type { HostUsage } from '#lib/apiTypes.js';
import { emptyHostUsage } from '#lib/server/empty.js';
import { mockHostUsage } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<HostUsage>(event, {
		path: (tenantId) => `/tenants/${tenantId}/host/earnings`,
		mock: () => mockHostUsage(),
		anonymous: emptyHostUsage()
	});
