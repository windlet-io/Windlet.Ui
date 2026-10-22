import type { HostUsage, Usage } from '#lib/apiTypes.js';

export function emptyUsage(): Usage {
	return { from: null, to: new Date().toISOString(), jobs: [], totals: [] };
}

export function emptyHostUsage(): HostUsage {
	return { from: null, to: new Date().toISOString(), jobs: [], totals: [], fee_rate: 0 };
}
