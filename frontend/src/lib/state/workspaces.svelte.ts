import type { InvitationToMe, WorkspaceEntry, WorkspaceList } from '#lib/apiTypes.js';
import { fetchOwn } from '#lib/fetchOwn.js';
import { accountHref, accountIdOf } from '#lib/navItems.js';
import { workTold } from '#lib/workspaceWork.js';
import { live } from './live.svelte';
import { forgetChoice, readText, writeChoice } from './remembered';
import { session } from './session.svelte';

class Workspaces {
	list = $state.raw<WorkspaceEntry[]>([]);
	invitations = $state.raw<InvitationToMe[]>([]);
	loaded = $state(false);
}

export const workspaces = new Workspaces();

const RETRIES = 3;
const RETRY_MS = 5000;

let asked = 0;
let waiting: (() => void)[] = [];

export const WORKSPACES_WAIT_MS = 3000;

export function whenWorkspacesRead(ms = WORKSPACES_WAIT_MS): Promise<void> {
	if (workspaces.loaded) return Promise.resolve();
	return new Promise((resolve) => {
		const done = () => {
			clearTimeout(timer);
			waiting = waiting.filter((w) => w !== done);
			resolve();
		};
		const timer = setTimeout(done, ms);
		waiting.push(done);
	});
}

export async function loadWorkspaces(own: string, retries = RETRIES): Promise<void> {
	const ticket = ++asked;
	const told = live.workspaces;
	try {
		const read = await fetchOwn<WorkspaceList>(`${accountHref(own)}/workspaces`);
		if (ticket !== asked) return;
		workspaces.list = live.workspaces && live.workspaces !== told ? workTold(read.workspaces, live.workspaces) : read.workspaces;
		workspaces.invitations = read.invitations;
		workspaces.loaded = true;
		[...waiting].forEach((w) => w());
	} catch {
		if (ticket === asked && retries > 0) setTimeout(() => void loadWorkspaces(own, retries - 1), RETRY_MS);
	}
}

export function recheckWorkspaces(): void {
	if (session.user?.accountId) void loadWorkspaces(session.user.accountId);
}

export function rereadWorkspacesOnStream(own: () => string | null | undefined): void {
	$effect(() => {
		const changed = live.workspaceChanged;
		const opened = live.opened;
		const id = own();
		if (id && (changed || opened)) void loadWorkspaces(id);
	});
	$effect(() => {
		if (live.workspaces) workspaces.list = live.workspaces;
	});
}

function rememberedOf(own: string): string {
	const kept = readText(`workspace:${own}`);
	return kept && workspaces.loaded && workspaces.list.some((w) => w.workspace_id === kept) ? kept : own;
}

export function shownAccount(path: string): string {
	const own = session.user?.accountId ?? '';
	const routed = accountIdOf(path) ?? (own ? rememberedOf(own) : own);
	return isShut(routed) ? own : routed;
}

export function rememberShown(path: string): void {
	const own = session.user?.accountId;
	if (!own || !workspaces.loaded) return;
	const routed = accountIdOf(path);
	const kept = readText(`workspace:${own}`);
	if (kept && kept !== own && !workspaces.list.some((w) => w.workspace_id === kept)) forgetChoice(`workspace:${own}`);
	if (routed && (routed === own || workspaces.list.some((w) => w.workspace_id === routed))) writeChoice(`workspace:${own}`, routed);
}

export function inWorkspace(path: string): boolean {
	const own = session.user?.accountId;
	return !!own && shownAccount(path) !== own;
}

export function workspaceNameOf(path: string): string | null {
	if (!inWorkspace(path)) return null;
	return workspaces.list.find((w) => w.workspace_id === shownAccount(path))?.name ?? null;
}

export function machinesHere(path: string): string {
	if (!inWorkspace(path)) return 'your own machines';
	const name = workspaceNameOf(path);
	return name ? `${name}'s machines` : "this workspace's machines";
}

export function isShut(accountId: string): boolean {
	if (!session.user?.accountId || accountId === session.user.accountId || !workspaces.loaded) return false;
	return !workspaces.list.some((w) => w.workspace_id === accountId);
}
