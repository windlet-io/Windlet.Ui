import type { RequestHandler } from './$types';
import type { MachineDetail } from '#lib/apiTypes.js';
import { isPeerName } from '#lib/ids.js';
import { mockMachineDetail } from '#lib/server/mockData.js';
import { ACCOUNT_BOUND, proxyRead } from '#lib/server/proxy.js';
import { json } from '#lib/server/utils.js';

export const GET: RequestHandler = (event) => {
	const peer = event.params.id;
	if (!isPeerName(peer)) return json({ error: 'Not found.' }, 404);
	return proxyRead<MachineDetail>(event, {
		path: (tenantId) => `/tenants/${tenantId}/host/machines/${encodeURIComponent(peer)}`,
		mock: () => mockMachineDetail(peer),
		anonymous: ACCOUNT_BOUND
	});
};
