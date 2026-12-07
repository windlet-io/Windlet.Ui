import { describe, expect, it } from 'vitest';
import type { WorkspaceEntry } from './apiTypes';
import { workElsewhere, workOf, workspacesOf, workTold } from './workspaceWork';

const entry = (workspace_id: string, name: string, work: Partial<WorkspaceEntry> = {}): WorkspaceEntry => ({ workspace_id, name, role: 'owner', joined_at: null, ...work });

describe('the work going on in a workspace (Windlet.Ui#240)', () => {
	it('is said from what list-workspaces counts, the running first, and is none when nothing is going on or nothing is told', () => {
		expect(workOf(entry('w-1', 'Lab', { orders_queued: 2, orders_running: 1, machines_onboarding: 1 }))).toBe('1 order running, 2 orders waiting, 1 machine being brought on');
		expect(workOf(entry('w-1', 'Lab', { orders_queued: 0, orders_running: 0, machines_onboarding: 0 }))).toBeNull();
		expect(workOf(entry('w-1', 'Lab'))).toBeNull();
		expect(workOf(undefined)).toBeNull();
	});

	it('names the other workspaces with work going on, never the one that is open', () => {
		const list = [entry('w-1', 'Lab', { orders_running: 1 }), entry('w-2', 'Paperwork'), entry('w-3', 'Studio', { machines_onboarding: 1 })];
		expect(workElsewhere(list, 'w-1')).toBe('Work going on in Studio');
		expect(workElsewhere(list, 'me')).toBe('Work going on in Lab, Studio');
		expect(workElsewhere(list, 'w-3')).toBe('Work going on in Lab');
		expect(workElsewhere([entry('w-2', 'Paperwork')], 'me')).toBeNull();
	});

	it('lays the work the stream told over a list read before it, by workspace, and leaves the rest of the read as it is', () => {
		const read = [entry('w-1', 'Lab renamed', { orders_running: 0 }), entry('w-2', 'Paperwork')];
		const told = [entry('w-1', 'Lab', { orders_queued: 1, orders_running: 2, machines_onboarding: 0 }), entry('w-9', 'Gone', { orders_running: 1 })];
		expect(workTold(read, told)).toEqual([entry('w-1', 'Lab renamed', { orders_queued: 1, orders_running: 2, machines_onboarding: 0 }), entry('w-2', 'Paperwork')]);
	});

	it("reads the stream's Workspaces as list-workspaces' list, and nothing from a frame that is not one", () => {
		const list = [entry('w-1', 'Lab', { orders_running: 1 })];
		expect(workspacesOf({ workspaces: list })).toEqual(list);
		expect(workspacesOf({ workspaces: [] })).toEqual([]);
		expect(workspacesOf({ workspaces: [{ name: 'Lab' }] })).toBeNull();
		expect(workspacesOf({})).toBeNull();
		expect(workspacesOf(null)).toBeNull();
	});
});
