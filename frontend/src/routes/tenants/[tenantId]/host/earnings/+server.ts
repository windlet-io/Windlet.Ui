import type { RequestHandler } from './$types';
import type { HostUsage } from '$lib/apiTypes';
import { emptyHostUsage } from '$lib/server/empty';
import { mockHostUsage } from '$lib/server/mockData';
import { proxyRead } from '$lib/server/proxy';

export const GET: RequestHandler = (event) =>
	proxyRead<HostUsage>(event, {
		path: (tenantId) => `/tenants/${tenantId}/host/earnings`,
		mock: () => mockHostUsage(),
		anonymous: emptyHostUsage()
	});
