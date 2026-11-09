import type { BestFact, CloudEventEnvelope, Menu } from '#lib/apiTypes.js';
import type { CashFact } from '#lib/cash.js';
import { applyEnvelope, EMPTY_LIVE, type LiveState, type RegistrationTold } from '#lib/liveFold.js';
import { accountHref } from '#lib/navItems.js';
import type { NodeChange } from '#lib/nodes.js';
import { menuOf } from '#lib/menu.js';
import { keepLogs, orderLogsOf, type HeardLogs } from '#lib/jobLogs.js';
import { keepKeyUse, keyUsedOf } from '#lib/keys.js';
import { keepNodeReadings, nodeReadingsOf, type NodeReadingsTold } from '#lib/nodeReadings.js';
import { keepReading, orderReadingOf, type HeardReadings } from '#lib/orderReadings.js';
import { FETCHING_HEARD_WITHIN_MS, inputsFetchingOf, type InputsFetching } from '#lib/phases.js';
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
	fetching = $state.raw<Record<string, InputsFetching>>({});
	readings = $state.raw<Record<string, HeardReadings>>({});
	nodeReadings = $state.raw<Record<string, NodeReadingsTold>>({});
	keyUses = $state.raw<Record<string, string>>({});
	orderLogs = $state.raw<Record<string, HeardLogs>>({});
	told = $state(0);
	cash = $state.raw<CashFact | null>(null);
	support = $state<string | null>(null);
	account = $state<string | null>(null);
	nodeChanged = $state<string | null>(null);
	workspaceChanged = $state<string | null>(null);
	ownWorkspaceChanged = $state<string | null>(null);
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
	live.workspaceChanged = next.workspaceChanged;
	live.orderChanged = next.orderChanged;
	live.registrations = next.registrations;
	live.seq = next.seq;
}

export function hear(telemetry: Telemetry): void {
	if (telemetry.type === 'Menu') live.menu = menuOf(telemetry.data) ?? live.menu;
	if (telemetry.type === 'OrderReadings') {
		const heard = orderReadingOf(telemetry.data);
		if (heard) live.readings = keepReading(live.readings, heard, Date.now());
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
	if (telemetry.type === 'InputsFetching') {
		const heard = inputsFetchingOf(telemetry.data, Date.now());
		if (heard) {
			const current = Object.entries(live.fetching).filter(([, f]) => heard.heard_at - f.heard_at <= FETCHING_HEARD_WITHIN_MS);
			live.fetching = { ...Object.fromEntries(current), [heard.order]: heard };
		}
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
		reportStreamLost();
		await wait(Math.min(Math.max(retry, 1) * 2 ** losses, Math.max(retry, MAX_RETRY_MS)), signal);
		losses += 1;
	}
}

let ownController: AbortController | null = null;
let ownId: string | null = null;

async function hearOwnWorkspaces(url: string, signal: AbortSignal): Promise<void> {
	let resume: string | null = null;
	while (!signal.aborted) {
		try {
			const headers: Record<string, string> = { Accept: 'text/event-stream' };
			if (resume) headers['Last-Event-ID'] = resume;
			const res = await fetch(url, { headers, cache: 'no-store', credentials: 'include', signal });
			if (res.ok && res.body && (res.headers.get('content-type') ?? '').includes('text/event-stream')) {
				const parser = createSseParser();
				const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
				for (;;) {
					const { value, done } = await reader.read();
					if (done) break;
					for (const frame of parser.push(value)) {
						if (frame.id !== null) resume = frame.id;
						const envelope = toEnvelope(frame);
						if (envelope?.type === 'WorkspaceChanged') live.ownWorkspaceChanged = envelope.id;
					}
				}
			}
		} catch {
			if (signal.aborted) return;
		}
		await wait(MAX_RETRY_MS, signal);
	}
}

export function followOwnWorkspaces(own: string | null): void {
	if (typeof window === 'undefined' || (own === ownId && (ownController || !own))) return;
	ownController?.abort();
	ownController = null;
	ownId = own;
	if (!own) return;
	ownController = new AbortController();
	void hearOwnWorkspaces(`${accountHref(own)}/events`, ownController.signal);
}

export function connectLive(id: string): void {
	if (typeof window === 'undefined' || (accountId === id && controller)) return;
	disconnectLive();
	accountId = id;
	controller = new AbortController();
	void run(`${accountHref(id)}/events`, controller.signal);
}

export function disconnectLive(): void {
	followOwnWorkspaces(null);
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
	live.workspaceChanged = null;
	live.ownWorkspaceChanged = null;
	live.orderChanged = {};
	live.registrations = {};
	live.menu = null;
	live.fetching = {};
	live.readings = {};
	live.nodeReadings = {};
	live.keyUses = {};
	live.orderLogs = {};
}
