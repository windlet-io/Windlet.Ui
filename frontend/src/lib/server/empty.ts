import type { Usage } from '#lib/apiTypes.js';

export function emptyUsage(): Usage {
	return { from: null, to: new Date().toISOString(), jobs: [], totals: [] };
}
