import type { BestFact, CloudEventEnvelope, Node, NodeState, Order, Workload } from './apiTypes';
import { applyNodeState, type NodeChange } from './nodes';
import { foldWorkloads, phaseOf } from './phases';

export interface LiveState {
	ids: ReadonlySet<string>;
	facts: BestFact[];
	nodes: Record<string, NodeChange>;
}

export const EMPTY_LIVE: LiveState = { ids: new Set(), facts: [], nodes: {} };

const NODE_STATES: NodeState[] = ['registered', 'up', 'lost'];

const ENDS_OR_STARTS = new Set(['JobStarted', 'JobFinished', 'JobFailed', 'JobStopped', 'PeerLost']);

export function isJobFact(type: string): boolean {
	return phaseOf(type) !== null || type === 'PeerLost';
}

export function applyEnvelope(state: LiveState, envelope: CloudEventEnvelope): LiveState {
	if (state.ids.has(envelope.id)) return state;
	if (isJobFact(envelope.type)) {
		const fact: BestFact = { type: envelope.type, time: envelope.time, data: envelope.data };
		if (envelope.correlationid) fact.correlationid = envelope.correlationid;
		return { ...state, ids: new Set(state.ids).add(envelope.id), facts: [...state.facts, fact] };
	}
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

export function foldOrders(rows: Order[], facts: BestFact[]): Order[] {
	if (facts.length === 0) return rows;
	const initial: Workload[] = rows.map((o) => ({ ...o, node: null, device: null, holder: null }));
	return foldWorkloads(facts, initial)
		.filter((w) => w.holder === null)
		.map(({ node: _n, device: _d, holder: _h, ...order }) => order);
}

export function foldNodeWorkloads(rows: Workload[], facts: BestFact[], node: string): Workload[] {
	if (facts.length === 0) return rows;
	return foldWorkloads(facts, rows).filter((w) => w.node === node);
}

export function layNodeStates(nodes: Node[], changes: Record<string, NodeChange>): Node[] {
	return Object.values(changes).reduce((acc, change) => applyNodeState(acc, change), nodes);
}

export function startsAndEnds(facts: BestFact[]): number {
	return facts.reduce((n, f) => (ENDS_OR_STARTS.has(f.type) ? n + 1 : n), 0);
}
