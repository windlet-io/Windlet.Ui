import type { Node, NodeState, NodeStatus, SizeStop } from './apiTypes';
import { formatBytes } from './format';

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

export function retiredLast<T extends Pick<Node, 'status'>>(nodes: T[]): T[] {
	return [...nodes.filter((n) => n.status !== 'retired'), ...nodes.filter((n) => n.status === 'retired')];
}

export interface DeviceSizeLine {
	device: string;
	name: string;
	sellsAs: string | null;
	next: string | null;
	stops: string[];
}

export function stopText(stop: SizeStop): string {
	switch (stop.floor) {
		case 'device_memory':
			return `${formatBytes(Math.max(0, (stop.needs_bytes ?? 0) - (stop.has_bytes ?? 0)))} more device memory`;
		case 'host_memory':
			return stop.has_bytes == null
				? `${formatBytes(stop.needs_bytes ?? 0)} of host memory for its jobs; the node does not say what it gives`
				: `${formatBytes(stop.needs_bytes ?? 0)} of host memory for its jobs, ${formatBytes(stop.has_bytes)} given (WINDLET_JOB_MEMORY)`;
		case 'compute':
			return stop.has_compute ? `${stop.needs_compute}, the card has ${stop.has_compute}` : `${stop.needs_compute}, which the card lacks`;
	}
}

// What the host space says of each card: the largest size it sells as, and the next size up with what stops it. The CPU is no card.
export function deviceSizes(node: Pick<Node, 'devices' | 'sizes'>): DeviceSizeLine[] {
	const devices = new Map(node.devices.map((d) => [d.id, d]));
	return (node.sizes ?? []).flatMap((s) => {
		const device = devices.get(s.device);
		if (device === undefined || !device.compute.some((c) => c.api !== 'cpu')) return [];
		return [{ device: s.device, name: device.name, sellsAs: s.sells_as.at(-1) ?? null, next: s.next?.size ?? null, stops: (s.next?.stopped_by ?? []).map(stopText) }];
	});
}
