import type { RequestHandler } from './$types';
import type { ClientOffers } from '#lib/apiTypes.js';
import { mockOffers } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<ClientOffers>(event, {
		path: (tenantId) => `/tenants/${tenantId}/client/offers`,
		mock: () => mockOffers(),
		anonymous: { menus: [] }
	});
