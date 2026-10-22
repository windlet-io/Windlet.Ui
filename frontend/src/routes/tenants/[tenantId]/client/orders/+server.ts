import type { RequestHandler } from './$types';
import type { ClientOrders } from '#lib/apiTypes.js';
import { mockOrders } from '#lib/server/mockData.js';
import { proxyRead } from '#lib/server/proxy.js';

export const GET: RequestHandler = (event) =>
	proxyRead<ClientOrders>(event, {
		path: (tenantId) => `/tenants/${tenantId}/client/orders`,
		mock: () => mockOrders(),
		anonymous: { orders: [] }
	});
