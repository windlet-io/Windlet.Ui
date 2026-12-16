import type { BestFact, CloudEventEnvelope, Node, NodeState, Order, Workload } from './apiTypes';
import { cashFactOf, type CashFact } from './cash';
import { applyNodeState, type NodeChange } from './nodes';
import { foldWorkloads, phaseOf } from './phases';

export interface RegistrationTold {
	id: string;
	status: string;
}

export interface LiveState {
	ids: ReadonlySet<string>;
	facts: BestFact[];
	nodes: Record<string, NodeChange>;
	cash: CashFact | null;
	support: string | null;
	account: string | null;
	nodeChanged: string | null;
	storageChanged: string | null;
	workspaceChanged: string | null;
	orderChanged: Record<string, string>;
	registrations: Record<string, RegistrationTold>;
	seq: number;
}

export const EMPTY_LIVE: LiveState = { ids: new Set(), facts: [], nodes: {}, cash: null, support: null, account: null, nodeChanged: null, storageChanged: null, workspaceChanged: null, orderChanged: {}, registrations: {}, seq: 0 };

const NODE_STATES: NodeState[] = ['registered', 'up', 'lost'];

const ENDS_OR_STARTS = new Set(['JobStarted', 'JobFinished', 'JobFailed', 'JobStopped', 'RunMetered']);

export function isJobFact(type: string): boolean {
	return phaseOf(type) !== null;
}

export function applyEnvelope(state: LiveState, envelope: CloudEventEnvelope): LiveState {
	if (state.ids.has(envelope.id)) return state;
	if (isJobFact(envelope.type) || ORDER_MOVES.has(envelope.type) || envelope.type === 'ResultLanded') {
		const seq = state.seq + 1;
		const fact: BestFact = { type: envelope.type, time: envelope.time, data: envelope.data, seq };
		if (envelope.correlationid) fact.correlationid = envelope.correlationid;
		return { ...state, ids: new Set(state.ids).add(envelope.id), facts: [...state.facts, fact], seq };
	}
	if (envelope.type === 'FeedbackSubmitted' || envelope.type === 'SupportReplyPosted') return { ...state, ids: new Set(state.ids).add(envelope.id), support: envelope.id };
	if (envelope.type === 'AccountChanged') return { ...state, ids: new Set(state.ids).add(envelope.id), account: envelope.id };
	if (envelope.type === 'WorkspaceChanged') return { ...state, ids: new Set(state.ids).add(envelope.id), workspaceChanged: envelope.id };
	if (envelope.type === 'NodeChanged') return { ...state, ids: new Set(state.ids).add(envelope.id), nodeChanged: envelope.id };
	if (envelope.type === 'StorageChanged') return { ...state, ids: new Set(state.ids).add(envelope.id), storageChanged: envelope.id };
	if (envelope.type === 'OrderChanged') {
		const order = envelope.correlationid ?? envelope.data.order;
		if (typeof order !== 'string') return state;
		return { ...state, ids: new Set(state.ids).add(envelope.id), orderChanged: { ...state.orderChanged, [order]: envelope.id } };
	}
	if (envelope.type === 'RegistrationChanged') {
		const { status, agent } = envelope.data;
		if (typeof status !== 'string' || typeof agent !== 'string') return state;
		return { ...state, ids: new Set(state.ids).add(envelope.id), registrations: { ...state.registrations, [agent]: { id: envelope.id, status } } };
	}
	const cash = cashFactOf(envelope.type, envelope.time, envelope.data);
	if (cash) return { ...state, ids: new Set(state.ids).add(envelope.id), cash };
	if (envelope.type === 'NodeStateChanged') {
		const name = envelope.data.node;
		const nodeState = envelope.data.state;
		if (typeof name !== 'string' || !NODE_STATES.includes(nodeState as NodeState)) return state;
		return {
			...state,
			ids: new Set(state.ids).add(envelope.id),
			nodes: { ...state.nodes, [name]: { name, state: nodeState as NodeState, at: envelope.time } }
		};
	}
	return state;
}

export function landedOf(order: Order, facts: BestFact[]): { count: number; bytes: number; own: boolean } {
	let count = order.landed_count ?? 0;
	let bytes = order.landed_bytes ?? 0;
	let own = Boolean(order.landed_store);
	for (const f of facts) {
		if (f.type !== 'ResultLanded' || f.data.order !== order.order) continue;
		if (typeof f.data.store === 'string') own = true;
		const told = f.data.landed_count;
		if (typeof told !== 'number' || told <= count) continue;
		count = told;
		bytes = typeof f.data.landed_bytes === 'number' ? f.data.landed_bytes : bytes;
	}
	return { count, bytes, own };
}

export function factsSince(facts: BestFact[], seq: number): BestFact[] {
	return facts.filter((f) => (f.seq ?? 0) > seq);
}

export function foldOrders(rows: Order[], facts: BestFact[]): Order[] {
	if (facts.length === 0) return rows;
	const initial: Workload[] = rows.map((o) => ({ ...o, node: o.node ?? null, device: o.device ?? null, holder: 'self' }));
	return foldWorkloads(facts, initial)
		.filter((w) => w.holder === 'self')
		.map(({ holder: _h, output_state, ...order }) => (output_state == null ? order : { ...order, output_state }));
}

export function foldNodeWorkloads(rows: Workload[], facts: BestFact[], node: string): Workload[] {
	if (facts.length === 0) return rows;
	return foldWorkloads(facts, rows).filter((w) => w.node === node);
}

export function layNodeStates(nodes: Node[], changes: Record<string, NodeChange>): Node[] {
	return Object.values(changes).reduce((acc, change) => applyNodeState(acc, change), nodes);
}

export const QUEUED_OR_PLACED: ReadonlySet<string> = new Set(['JobQueued', 'JobPlaced']);

export const PLACED: ReadonlySet<string> = new Set(['JobPlaced']);

export function factsOf(facts: BestFact[], types: ReadonlySet<string>): number {
	return facts.reduce((n, f) => (types.has(f.type) ? n + 1 : n), 0);
}

const ORDER_MOVES = new Set([...ENDS_OR_STARTS, 'JobQueued', 'JobPlaced', 'ImagePulled', 'InputsFetched', 'JobListening', 'OutputsStored', 'OutputFailed', 'OutputForgotten', 'OutputExpired', 'JobStopping']);

export function movesOf(facts: BestFact[], order: string | null): number {
	if (order === null) return 0;
	return facts.reduce((n, f) => (f.correlationid === order && ORDER_MOVES.has(f.type) ? n + 1 : n), 0);
}

const RUN_ENDS = new Set(['JobFinished', 'JobFailed', 'JobStopped']);

export function endsOf(facts: BestFact[], order: string): number {
	return facts.reduce((n, f) => (f.correlationid === order && RUN_ENDS.has(f.type) ? n + 1 : n), 0);
}

export function startsAndEnds(facts: BestFact[]): number {
	return factsOf(facts, ENDS_OR_STARTS);
}
