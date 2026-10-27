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

export interface NodeBadge {
	label: string;
	tone: 'success' | 'warning' | 'danger' | '';
	live: boolean;
	closed: boolean;
	takesOrders: boolean;
}

export function nodeBadge(node: Pick<Node, 'state' | 'status'>): NodeBadge {
	if (node.status === 'retired') return { label: 'Retired', tone: '', live: false, closed: false, takesOrders: false };
	const closed = node.status === 'closed';
	return { label: NODE_STATE_LABEL[node.state], tone: NODE_STATE_TONE[node.state], live: node.state === 'up', closed, takesOrders: node.status === 'open' };
}

export function nodesUp(nodes: Pick<Node, 'state' | 'status'>[]): { up: number; total: number } {
	const serving = nodes.filter((n) => n.status !== 'retired');
	return { up: serving.filter((n) => n.state === 'up').length, total: serving.length };
}

export function retiredLast<T extends Pick<Node, 'status'>>(nodes: T[]): T[] {
	return [...nodes.filter((n) => n.status !== 'retired'), ...nodes.filter((n) => n.status === 'retired')];
}
