import type { RequestHandler } from './$types';
import type { ClientOffers } from '$lib/apiTypes';
import { mockOffers } from '$lib/server/mockData';
import { proxyRead } from '$lib/server/proxy';

export const GET: RequestHandler = (event) =>
	proxyRead<ClientOffers>(event, {
		path: (tenantId) => `/tenants/${tenantId}/client/offers`,
		mock: () => mockOffers(),
		anonymous: { menus: [] }
	});
