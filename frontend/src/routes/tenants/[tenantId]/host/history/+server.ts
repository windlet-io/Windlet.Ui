import type { RequestHandler } from './$types';
import type { HostHistory } from '#lib/apiTypes.js';
import { mockHostHistory } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<HostHistory>(event, {
		path: (tenantId) => `/tenants/${tenantId}/host/history`,
		mock: () => mockHostHistory(),
		anonymous: { workloads: [] }
	});
