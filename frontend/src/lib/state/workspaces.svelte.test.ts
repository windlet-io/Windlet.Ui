import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceEntry } from '#lib/apiTypes.js';
import { fetchOwn } from '#lib/fetchOwn.js';
import { live } from './live.svelte';
import { setUser } from './session.svelte';
import { inWorkspace, isShut, machinesHere, loadWorkspaces, recheckWorkspaces, rememberShown, rereadWorkspacesOnStream, shownAccount, whenWorkspacesRead, workspaceNameOf, workspaces } from './workspaces.svelte';

vi.mock('#lib/fetchOwn.js', () => ({ fetchOwn: vi.fn() }));

const ME = 'me';
const SPACE = 'space';
const ELSEWHERE = 'elsewhere';
const entry: WorkspaceEntry = { workspace_id: SPACE, name: 'Acme', role: 'member', joined_at: null };

function signedIn(list: WorkspaceEntry[] | null) {
	setUser({ accountId: ME, email: 'a@example.com', authenticated: true });
	workspaces.list = list ?? [];
	workspaces.invitations = [];
	workspaces.loaded = list !== null;
}

afterEach(() => {
	setUser(null);
	workspaces.list = [];
	workspaces.invitations = [];
	workspaces.loaded = false;
	vi.useRealTimers();
	vi.mocked(fetchOwn).mockReset();
});

describe('which account a page is showing', () => {
	it("is the person's own account, never shut", () => {
		signedIn([entry]);
		expect(isShut(ME)).toBe(false);
		expect(shownAccount(`/accounts/${ME}/bill`)).toBe(ME);
		expect(inWorkspace(`/accounts/${ME}/bill`)).toBe(false);
		expect(workspaceNameOf(`/accounts/${ME}`)).toBeNull();
		expect(machinesHere(`/accounts/${ME}/orders/o-1`)).toBe('your own machines');
	});

	it('is a workspace the person is in', () => {
		signedIn([entry]);
		expect(isShut(SPACE)).toBe(false);
		expect(shownAccount(`/accounts/${SPACE}/members`)).toBe(SPACE);
		expect(inWorkspace(`/accounts/${SPACE}/members`)).toBe(true);
		expect(workspaceNameOf(`/accounts/${SPACE}`)).toBe('Acme');
		expect(machinesHere(`/accounts/${SPACE}/orders/o-1`)).toBe("Acme's machines");
		signedIn(null);
		expect(machinesHere(`/accounts/${SPACE}/orders/o-1`)).toBe("this workspace's machines");
	});

	it("falls back to the person's own for one they are not in", () => {
		signedIn([entry]);
		expect(isShut(ELSEWHERE)).toBe(true);
		expect(shownAccount(`/accounts/${ELSEWHERE}`)).toBe(ME);
		expect(inWorkspace(`/accounts/${ELSEWHERE}`)).toBe(false);
	});

	it('stays the workspace last opened on a page whose address names no account, until another is opened', () => {
		const items: Record<string, string> = {};
		vi.stubGlobal('localStorage', { getItem: (k: string) => items[k] ?? null, setItem: (k: string, v: string) => void (items[k] = v), removeItem: () => undefined, clear: () => undefined, key: () => null, length: 0 });
		signedIn([entry]);
		expect(shownAccount('/')).toBe(ME);
		rememberShown(`/accounts/${SPACE}/orders/x`);
		expect(shownAccount('/')).toBe(SPACE);
		expect(shownAccount('/docs')).toBe(SPACE);
		expect(inWorkspace('/')).toBe(true);
		rememberShown('/docs');
		expect(shownAccount('/')).toBe(SPACE);
		rememberShown(`/accounts/${ELSEWHERE}`);
		expect(shownAccount('/')).toBe(SPACE);
		rememberShown(`/accounts/${ME}/bill`);
		expect(shownAccount('/')).toBe(ME);
		rememberShown(`/accounts/${SPACE}`);
		setUser({ accountId: 'someone-else', email: 'b@example.com', authenticated: true });
		expect(shownAccount('/')).toBe('someone-else');
		signedIn([]);
		expect(shownAccount('/')).toBe(ME);
		vi.unstubAllGlobals();
	});

	it('trusts a remembered workspace only once the list says the person is in it, and forgets one they are no longer in', () => {
		const items: Record<string, string> = { 'windlet-choice:workspace:me': SPACE };
		vi.stubGlobal('localStorage', { getItem: (k: string) => items[k] ?? null, setItem: (k: string, v: string) => void (items[k] = v), removeItem: (k: string) => void delete items[k], clear: () => undefined, key: () => null, length: 0 });
		signedIn(null);
		expect(shownAccount('/')).toBe(ME);
		rememberShown(`/accounts/${ELSEWHERE}`);
		expect(items['windlet-choice:workspace:me']).toBe(SPACE);
		signedIn([entry]);
		expect(shownAccount('/')).toBe(SPACE);
		signedIn([]);
		expect(shownAccount('/')).toBe(ME);
		rememberShown('/docs');
		expect(items['windlet-choice:workspace:me']).toBeUndefined();
		vi.unstubAllGlobals();
	});

	it('waits for the list to be read, however many reads race, and no longer than its bound', async () => {
		vi.useFakeTimers();
		signedIn(null);
		let resolved = false;
		const waited = whenWorkspacesRead(3000).then(() => (resolved = true));
		vi.mocked(fetchOwn).mockResolvedValue({ workspaces: [entry], invitations: [] });
		const first = loadWorkspaces(ME);
		const second = loadWorkspaces(ME);
		await first;
		await second;
		await waited;
		expect(resolved).toBe(true);
		expect(workspaces.loaded).toBe(true);
		signedIn(null);
		let late = false;
		const bounded = whenWorkspacesRead(3000).then(() => (late = true));
		await vi.advanceTimersByTimeAsync(2999);
		expect(late).toBe(false);
		await vi.advanceTimersByTimeAsync(1);
		await bounded;
		expect(late).toBe(true);
	});

	it('shuts nothing before the list is read, which leaves the answer to the API', () => {
		signedIn(null);
		expect(isShut(ELSEWHERE)).toBe(false);
		expect(shownAccount(`/accounts/${ELSEWHERE}`)).toBe(ELSEWHERE);
	});

	it('is the route alone for nobody signed in', () => {
		expect(isShut(SPACE)).toBe(false);
		expect(inWorkspace(`/accounts/${SPACE}`)).toBe(false);
	});
});

describe('rereadWorkspacesOnStream', () => {
	it('reads the list on a change, and on a stream that opens after a change was heard', () => {
		vi.mocked(fetchOwn).mockResolvedValue({ workspaces: [], invitations: [] });
		const stop = $effect.root(() => rereadWorkspacesOnStream(() => ME));
		flushSync();
		const before = vi.mocked(fetchOwn).mock.calls.length;

		live.workspaceChanged = 'w-1';
		flushSync();
		expect(vi.mocked(fetchOwn).mock.calls.length).toBe(before + 1);

		live.opened += 1;
		flushSync();
		expect(vi.mocked(fetchOwn).mock.calls.length).toBe(before + 2);

		stop();
		live.workspaceChanged = null;
	});

	it("takes the list the stream tells as Workspaces, with the work going on in each (Windlet.Ui#240)", () => {
		const stop = $effect.root(() => rereadWorkspacesOnStream(() => null));
		live.workspaces = [{ ...entry, orders_running: 1 }];
		flushSync();
		expect(workspaces.list).toEqual([{ ...entry, orders_running: 1 }]);
		stop();
		live.workspaces = null;
	});

	it('reads nothing for nobody signed in', () => {
		const stop = $effect.root(() => rereadWorkspacesOnStream(() => null));
		live.opened += 1;
		flushSync();
		expect(fetchOwn).not.toHaveBeenCalled();
		stop();
	});
});

describe('loadWorkspaces', () => {
	it('holds the list and the invitations', async () => {
		signedIn(null);
		vi.mocked(fetchOwn).mockResolvedValue({ workspaces: [entry], invitations: [] });
		await loadWorkspaces(ME);
		expect(fetchOwn).toHaveBeenCalledWith(`/accounts/${ME}/workspaces`);
		expect(workspaces.list).toEqual([entry]);
		expect(workspaces.loaded).toBe(true);
	});

	it('keeps the work the stream told while a read was on its way, which answered what stood before it', async () => {
		signedIn(null);
		let answer: (list: { workspaces: WorkspaceEntry[]; invitations: [] }) => void = () => {};
		vi.mocked(fetchOwn).mockReturnValue(new Promise((resolve) => (answer = resolve)));
		const reading = loadWorkspaces(ME);
		live.workspaces = [{ ...entry, orders_running: 1 }];
		answer({ workspaces: [{ ...entry, name: 'Acme Robotics', orders_running: 0 }], invitations: [] });
		await reading;
		expect(workspaces.list).toEqual([{ ...entry, name: 'Acme Robotics', orders_running: 1 }]);
		live.workspaces = null;
	});

	it('takes a read over what the stream told before it began, since the read is the later of the two', async () => {
		signedIn(null);
		live.workspaces = [{ ...entry, orders_running: 1 }];
		vi.mocked(fetchOwn).mockResolvedValue({ workspaces: [{ ...entry, orders_running: 0 }], invitations: [] });
		await loadWorkspaces(ME);
		expect(workspaces.list).toEqual([{ ...entry, orders_running: 0 }]);
		live.workspaces = null;
	});

	it("is read again for the signed-in person when a page is refused, so the layout can say they are out", async () => {
		signedIn(null);
		vi.mocked(fetchOwn).mockResolvedValue({ workspaces: [], invitations: [] });
		recheckWorkspaces();
		await vi.waitFor(() => expect(workspaces.loaded).toBe(true));
		expect(fetchOwn).toHaveBeenCalledWith(`/accounts/${ME}/workspaces`);
	});

	it('tries a failed read again, a few times, and stays unread in between', async () => {
		vi.useFakeTimers();
		signedIn(null);
		vi.mocked(fetchOwn).mockRejectedValue(new Error('502'));
		await loadWorkspaces(ME);
		expect(workspaces.loaded).toBe(false);
		for (let i = 0; i < 6; i++) await vi.advanceTimersByTimeAsync(5000);
		expect(vi.mocked(fetchOwn).mock.calls.length).toBe(4);

		vi.mocked(fetchOwn).mockReset();
		vi.mocked(fetchOwn).mockRejectedValueOnce(new Error('502')).mockResolvedValue({ workspaces: [entry], invitations: [] });
		await loadWorkspaces(ME);
		await vi.advanceTimersByTimeAsync(5000);
		expect(workspaces.loaded).toBe(true);
		expect(workspaces.list).toEqual([entry]);
	});
});
