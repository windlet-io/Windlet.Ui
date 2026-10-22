import type { RequestHandler } from './$types';
import type { AccountView } from '#lib/apiTypes.js';
import { mockAccount } from '#lib/server/mockData.js';
import { ACCOUNT_BOUND, proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<AccountView>(event, {
		path: (accountId) => `/accounts/${accountId}/account`,
		mock: (accountId) => mockAccount(accountId),
		anonymous: ACCOUNT_BOUND
	});
