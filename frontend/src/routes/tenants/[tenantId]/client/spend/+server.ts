import type { RequestHandler } from './$types';
import type { Usage } from '$lib/apiTypes';
import { emptyUsage } from '$lib/server/empty';
import { mockSpend } from '$lib/server/mockData';
import { proxyRead } from '$lib/server/proxy';

export const GET: RequestHandler = (event) =>
	proxyRead<Usage>(event, {
		path: (tenantId) => `/tenants/${tenantId}/client/spend`,
		mock: () => mockSpend(),
		anonymous: emptyUsage()
	});
