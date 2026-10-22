import type { RequestHandler } from './$types';
import type { AccountView } from '#lib/apiTypes.js';
import { mockAccount } from '#lib/server/mockData.js';
import { ACCOUNT_BOUND, proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<AccountView>(event, {
		path: (tenantId) => `/tenants/${tenantId}/account`,
		mock: (tenantId) => mockAccount(tenantId),
		anonymous: ACCOUNT_BOUND
	});
