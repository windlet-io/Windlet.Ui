import type { WorkspaceEntry } from './apiTypes';

type Work = Pick<WorkspaceEntry, 'orders_queued' | 'orders_running' | 'machines_onboarding'>;

const counted = (n: number | undefined, one: string, many: string): string[] => (n && n > 0 ? [`${n} ${n === 1 ? one : many}`] : []);

export function workOf(w: Work | null | undefined): string | null {
	if (!w) return null;
	const said = [
		...counted(w.orders_running, 'order running', 'orders running'),
		...counted(w.orders_queued, 'order waiting', 'orders waiting'),
		...counted(w.machines_onboarding, 'machine being brought on', 'machines being brought on')
	];
	return said.length > 0 ? said.join(', ') : null;
}

export function workElsewhere(list: WorkspaceEntry[], shown: string): string | null {
	const busy = list.filter((w) => w.workspace_id !== shown && workOf(w) !== null);
	return busy.length > 0 ? `Work going on in ${busy.map((w) => w.name ?? 'a workspace').join(', ')}` : null;
}

export function workTold(read: WorkspaceEntry[], told: WorkspaceEntry[]): WorkspaceEntry[] {
	return read.map((w) => {
		const later = told.find((t) => t.workspace_id === w.workspace_id);
		return later ? { ...w, orders_queued: later.orders_queued, orders_running: later.orders_running, machines_onboarding: later.machines_onboarding } : w;
	});
}

export function workspacesOf(data: unknown): WorkspaceEntry[] | null {
	if (!data || typeof data !== 'object') return null;
	const list = (data as Record<string, unknown>).workspaces;
	if (!Array.isArray(list)) return null;
	const whole = list.every((w) => w && typeof w === 'object' && typeof (w as Record<string, unknown>).workspace_id === 'string' && typeof (w as Record<string, unknown>).role === 'string');
	return whole ? (list as WorkspaceEntry[]) : null;
}
