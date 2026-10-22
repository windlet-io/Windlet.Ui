import type { RequestHandler } from './$types';
import type { HostOverview } from '$lib/apiTypes';
import { emptyHostUsage } from '$lib/server/empty';
import { mockHostOverview } from '$lib/server/mockData';
import { proxyRead } from '$lib/server/proxy';

export const GET: RequestHandler = (event) =>
	proxyRead<HostOverview>(event, {
		path: (tenantId) => `/tenants/${tenantId}/host`,
		mock: () => mockHostOverview(),
		anonymous: { machines: [], workloads: [], usage: emptyHostUsage() }
	});
