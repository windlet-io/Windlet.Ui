import type { RequestHandler } from './$types';
import type { ClientOrders } from '$lib/apiTypes';
import { mockOrders } from '$lib/server/mockData';
import { proxyRead } from '$lib/server/proxy';

export const GET: RequestHandler = (event) =>
	proxyRead<ClientOrders>(event, {
		path: (tenantId) => `/tenants/${tenantId}/client/orders`,
		mock: () => mockOrders(),
		anonymous: { orders: [] }
	});
