import type { RequestHandler } from './$types';
import type { HostOverview } from '#lib/apiTypes.js';
import { emptyHostUsage } from '#lib/server/empty.js';
import { mockHostOverview } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<HostOverview>(event, {
		path: (tenantId) => `/tenants/${tenantId}/host`,
		mock: () => mockHostOverview(),
		anonymous: { machines: [], workloads: [], usage: emptyHostUsage() }
	});
