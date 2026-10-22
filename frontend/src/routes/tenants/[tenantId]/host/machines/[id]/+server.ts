import type { RequestHandler } from './$types';
import type { MachineDetail } from '$lib/apiTypes';
import { isPeerName } from '$lib/ids';
import { mockMachineDetail } from '$lib/server/mockData';
import { ACCOUNT_BOUND, proxyRead } from '$lib/server/proxy';
import { json } from '$lib/server/utils';

export const GET: RequestHandler = (event) => {
	const peer = event.params.id;
	if (!isPeerName(peer)) return json({ error: 'Not found.' }, 404);
	return proxyRead<MachineDetail>(event, {
		path: (tenantId) => `/tenants/${tenantId}/host/machines/${encodeURIComponent(peer)}`,
		mock: () => mockMachineDetail(peer),
		anonymous: ACCOUNT_BOUND
	});
};
