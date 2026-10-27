import type { Node, NodeState, NodeStatus } from './apiTypes';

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
	noOrders: string | null;
}

const NO_ORDERS: Record<NodeStatus, string | null> = {
	onboarding: 'not open yet: no order is placed on it',
	onboarded: 'not open yet: no order is placed on it',
	open: null,
	closed: 'closed: no order is placed on it',
	retired: 'retired: no order is placed on it'
};

export function nodeBadge(node: Pick<Node, 'state' | 'status'>): NodeBadge {
	const noOrders = NO_ORDERS[node.status];
	if (node.status === 'retired') return { label: 'Retired', tone: '', live: false, closed: false, takesOrders: false, noOrders };
	return { label: NODE_STATE_LABEL[node.state], tone: NODE_STATE_TONE[node.state], live: node.state === 'up', closed: node.status === 'closed', takesOrders: noOrders === null, noOrders };
}

export function nodesUp(nodes: Pick<Node, 'state' | 'status'>[]): { up: number; total: number } {
	const serving = nodes.filter((n) => n.status !== 'retired');
	return { up: serving.filter((n) => n.state === 'up').length, total: serving.length };
}

export function retiredLast<T extends Pick<Node, 'status'>>(nodes: T[]): T[] {
	return [...nodes.filter((n) => n.status !== 'retired'), ...nodes.filter((n) => n.status === 'retired')];
}
