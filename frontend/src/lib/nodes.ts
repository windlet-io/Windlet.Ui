import type { Node, NodeState } from './apiTypes';

export interface NodeChange {
	name: string;
	state: NodeState;
	at: string;
}

export function applyNodeState(nodes: Node[], change: NodeChange): Node[] {
	return nodes.map((n) =>
		n.name === change.name && (n.observed_at === null || Date.parse(change.at) > Date.parse(n.observed_at)) ? { ...n, state: change.state, observed_at: change.at } : n
	);
}

export const NODE_STATE_LABEL: Record<NodeState, string> = {
	registered: 'Registered',
	up: 'Up',
	lost: 'Lost'
};

export const NODE_STATE_TONE: Record<NodeState, 'success' | 'warning' | 'danger'> = {
	registered: 'warning',
	up: 'success',
	lost: 'danger'
};
