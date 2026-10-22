import type { RequestHandler } from './$types';
import type { HostHistory } from '$lib/apiTypes';
import { mockHostHistory } from '$lib/server/mockData';
import { proxyRead } from '$lib/server/proxy';

export const GET: RequestHandler = (event) =>
	proxyRead<HostHistory>(event, {
		path: (tenantId) => `/tenants/${tenantId}/host/history`,
		mock: () => mockHostHistory(),
		anonymous: { workloads: [] }
	});
