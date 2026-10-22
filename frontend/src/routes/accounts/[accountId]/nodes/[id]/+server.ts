import type { RequestHandler } from './$types';
import type { NodeDetail } from '#lib/apiTypes.js';
import { isNodeName } from '#lib/ids.js';
import { mockNodeDetail } from '#lib/server/mockData.js';
import { ACCOUNT_BOUND, proxyRead } from '#lib/server/proxy.js';
import { json } from '#lib/server/utils.js';

export const GET: RequestHandler = (event) => {
	const name = event.params.id;
	if (!isNodeName(name)) return json({ error: 'Not found.' }, 404);
	return proxyRead<NodeDetail>(event, {
		path: (accountId) => `/accounts/${accountId}/nodes/${encodeURIComponent(name)}`,
		mock: () => mockNodeDetail(name),
		anonymous: ACCOUNT_BOUND
	});
};
