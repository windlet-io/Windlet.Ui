import type { BestFact, CloudEventEnvelope, Menu, WorkspaceEntry } from '#lib/apiTypes.js';
import type { CashFact } from '#lib/cash.js';
import { applyEnvelope, EMPTY_LIVE, type LiveState, type RegistrationTold } from '#lib/liveFold.js';
import { accountHref } from '#lib/navItems.js';
import type { NodeChange } from '#lib/nodes.js';
import { menuOf, quotesPrices } from '#lib/menu.js';
import { keepLogs, orderLogsOf, type HeardLogs } from '#lib/jobLogs.js';
import { keepKeyUse, keyUsedOf } from '#lib/keys.js';
import { workspacesOf } from '#lib/workspaceWork.js';
import { keepNodeReadings, nodeReadingsOf, type NodeReadingsTold } from '#lib/nodeReadings.js';
import { keepReading, orderReadingOf, type HeardReadings } from '#lib/orderReadings.js';
import { FETCHING_HEARD_WITHIN_MS, inputsFetchingOf, jobStartingOf, pullProgressOf, type InputsFetching, type JobStarting, type PullProgress } from '#lib/phases.js';
import { createSseParser, toEnvelope, toTelemetry, type Telemetry } from '#lib/sse.js';
import { wait } from '#lib/wait.js';
import { reportStreamLost, reportStreamRestored } from './connectivity.svelte';
import { recheckSession, session, whenSessionRenewed } from './session.svelte';

const DEFAULT_RETRY_MS = 3000;
const REFUSED_RETRY_MS = 60_000;
const MAX_RETRY_MS = 30_000;

class Live {
	facts = $state.raw<BestFact[]>([]);
	nodes = $state.raw<Record<string, NodeChange>>({});
	menu = $state.raw<Menu | null>(null);
	charged = $state<boolean | null>(null);
	fetching = $state.raw<Record<string, InputsFetching>>({});
	pulls = $state.raw<Record<string, PullProgress>>({});
	starting = $state.raw<Record<string, JobStarting>>({});
	readings = $state.raw<Record<string, HeardReadings>>({});
	nodeReadings = $state.raw<Record<string, NodeReadingsTold>>({});
	keyUses = $state.raw<Record<string, string>>({});
	orderLogs = $state.raw<Record<string, HeardLogs>>({});
	told = $state(0);
	cash = $state.raw<CashFact | null>(null);
	support = $state<string | null>(null);
	account = $state<string | null>(null);
	nodeChanged = $state<string | null>(null);
	storageChanged = $state<string | null>(null);
	workspaceChanged = $state<string | null>(null);
	workspaces = $state.raw<WorkspaceEntry[] | null>(null);
	orderChanged = $state.raw<Record<string, string>>({});
	registrations = $state.raw<Record<string, RegistrationTold>>({});
	opened = $state(0);
	seq = $state(0);
}

export const live = new Live();

let state: LiveState = EMPTY_LIVE;
let accountId: string | null = null;
let controller: AbortController | null = null;
let lastEventId: string | null = null;

export function receive(envelope: CloudEventEnvelope): void {
	const next = applyEnvelope(state, envelope);
	if (next === state) return;
	state = next;
	live.facts = next.facts;
	live.nodes = next.nodes;
	live.cash = next.cash;
	live.support = next.support;
	live.account = next.account;
	live.nodeChanged = next.nodeChanged;
	live.storageChanged = next.storageChanged;
	live.workspaceChanged = next.workspaceChanged;
	live.orderChanged = next.orderChanged;
	live.registrations = next.registrations;
	live.seq = next.seq;
}

export function quotedNow(): boolean {
	return quotesPrices({ charged: live.charged ?? undefined });
}

function keepHeard<T extends { order: string; heard_at: number }>(kept: Record<string, T>, heard: T): Record<string, T> {
	const current = Object.entries(kept).filter(([, k]) => heard.heard_at - k.heard_at <= FETCHING_HEARD_WITHIN_MS);
	return { ...Object.fromEntries(current), [heard.order]: heard };
}

export function hear(telemetry: Telemetry): void {
	if (telemetry.type === 'Menu') {
		const told = menuOf(telemetry.data);
		if (told) {
			live.menu = told;
			live.charged = told.charged ?? null;
		}
	}
	if (telemetry.type === 'OrderReadings') {
		const heard = orderReadingOf(telemetry.data);
		if (heard) live.readings = keepReading(live.readings, heard, Date.now());
	}
	if (telemetry.type === 'Workspaces') {
		const told = workspacesOf(telemetry.data);
		if (told) live.workspaces = told;
	}
	if (telemetry.type === 'KeyUsed') {
		const told = keyUsedOf(telemetry.data);
		if (told) live.keyUses = keepKeyUse(live.keyUses, told);
	}
	if (telemetry.type === 'NodeReadings') {
		const heard = nodeReadingsOf(telemetry.data, live.told + 1);
		const next = heard ? keepNodeReadings(live.nodeReadings, heard) : live.nodeReadings;
		if (heard && next !== live.nodeReadings) {
			live.told = heard.heard;
			live.nodeReadings = next;
		}
	}
	if (telemetry.type === 'OrderLogs') {
		const told = orderLogsOf(telemetry.data);
		if (told) live.orderLogs = keepLogs(live.orderLogs, told, Date.now());
	}
	if (telemetry.type === 'PullProgress') {
		const heard = pullProgressOf(telemetry.data, Date.now());
		if (heard) live.pulls = keepHeard(live.pulls, heard);
	}
	if (telemetry.type === 'JobStarting') {
		const heard = jobStartingOf(telemetry.data, Date.now());
		if (heard) live.starting = keepHeard(live.starting, heard);
	}
	if (telemetry.type === 'InputsFetching') {
		const heard = inputsFetchingOf(telemetry.data, Date.now());
		if (heard) live.fetching = keepHeard(live.fetching, heard);
	}
}

async function run(url: string, signal: AbortSignal): Promise<void> {
	let retry = DEFAULT_RETRY_MS;
	let losses = 0;
	let logged = false;
	while (!signal.aborted) {
		try {
			const headers: Record<string, string> = { Accept: 'text/event-stream' };
			if (lastEventId) headers['Last-Event-ID'] = lastEventId;
			const res = await fetch(url, { headers, cache: 'no-store', credentials: 'include', signal });
			if (res.status === 401 || res.status === 403) {
				reportStreamRestored();
				await recheckSession();
				if (signal.aborted) return;
				if (session.expired) await whenSessionRenewed(signal);
				else await wait(REFUSED_RETRY_MS, signal);
				continue;
			} else if (res.ok && res.body && (res.headers.get('content-type') ?? '').includes('text/event-stream')) {
				reportStreamRestored();
				losses = 0;
				logged = false;
				live.menu = null;
				live.opened += 1;
				const parser = createSseParser();
				const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
				for (;;) {
					const { value, done } = await reader.read();
					if (done) break;
					for (const frame of parser.push(value)) {
						if (frame.id !== null) lastEventId = frame.id;
						const envelope = toEnvelope(frame);
						const telemetry = envelope ? null : toTelemetry(frame);
						if (envelope) receive(envelope);
						else if (telemetry) hear(telemetry);
					}
					retry = parser.retry ?? retry;
				}
			}
		} catch (err) {
			if (signal.aborted) return;
			if (!logged) console.error('[live] the event stream failed', err);
			logged = true;
		}
		if (signal.aborted) return;
		live.menu = null;
		live.fetching = {};
		live.pulls = {};
		live.starting = {};
		reportStreamLost();
		await wait(Math.min(Math.max(retry, 1) * 2 ** losses, Math.max(retry, MAX_RETRY_MS)), signal);
		losses += 1;
	}
}

export function connectLive(id: string): void {
	if (typeof window === 'undefined' || (accountId === id && controller)) return;
	disconnectLive();
	accountId = id;
	controller = new AbortController();
	void run(`${accountHref(id)}/events`, controller.signal);
}

export function disconnectLive(): void {
	controller?.abort();
	controller = null;
	accountId = null;
	lastEventId = null;
	state = { ...EMPTY_LIVE, seq: state.seq };
	live.facts = [];
	live.nodes = {};
	live.cash = null;
	live.support = null;
	live.account = null;
	live.nodeChanged = null;
	live.storageChanged = null;
	live.workspaceChanged = null;
	live.workspaces = null;
	live.orderChanged = {};
	live.registrations = {};
	live.menu = null;
	live.charged = null;
	live.fetching = {};
	live.pulls = {};
	live.starting = {};
	live.readings = {};
	live.nodeReadings = {};
	live.keyUses = {};
	live.orderLogs = {};
}
