import type { Node, NodeFloor, NodeFloorName, NodeState, NodeStatus, SizeStop } from './apiTypes';
import { formatBytes, formatNumber } from './format';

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
	held: boolean;
	draining: boolean;
}

const NO_ORDERS: Record<NodeStatus, string | null> = {
	onboarding: 'not open yet: no order is placed on it',
	onboarded: 'not open yet: no order is placed on it',
	open: null,
	closed: 'closed: no order is placed on it',
	retired: 'retired: no order is placed on it'
};

export const HELD = 'held: its build is older than the platform serves, so no order is placed on it';
export const DRAINING = 'upgrading itself: no new order is placed on it, the ones it runs end first';

export function nodeBadge(node: Pick<Node, 'state' | 'status' | 'held' | 'draining'>): NodeBadge {
	const held = node.status !== 'retired' && !!node.held;
	const draining = node.status !== 'retired' && !held && node.draining === true;
	const noOrders = NO_ORDERS[node.status] ?? (held ? HELD : draining ? DRAINING : null);
	if (node.status === 'retired') return { label: 'Retired', tone: '', live: false, closed: false, takesOrders: false, noOrders, held, draining };
	return {
		label: NODE_STATE_LABEL[node.state],
		tone: NODE_STATE_TONE[node.state],
		live: node.state === 'up',
		closed: node.status === 'closed',
		takesOrders: noOrders === null,
		noOrders,
		held,
		draining
	};
}

export const IDLE_NOTICE = 'Nothing has been placed on this node since then. A machine you rent is charged by its provider until you delete it: when you are done with it, ask your agent to give it back, or close and retire the node here and delete the machine at the provider.';

export function idleSince(node: Pick<Node, 'state' | 'status' | 'idle_since'>): string | null {
	return node.status === 'open' && node.state === 'up' && typeof node.idle_since === 'string' && node.idle_since.length > 0 ? node.idle_since : null;
}

export function shortBuild(build: string | null | undefined): string | null {
	return build ? build.slice(0, 7) : null;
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
			return stop.needs_bytes == null || stop.has_bytes == null
				? 'more device memory'
				: `${formatBytes(stop.needs_bytes - stop.has_bytes)} more device memory`;
		case 'host_memory': {
			const needs = stop.needs_bytes == null ? 'more host memory for its jobs' : `${formatBytes(stop.needs_bytes)} of host memory for its jobs`;
			return stop.has_bytes == null
				? `${needs}; the node does not say what it gives`
				: `${needs}, ${formatBytes(stop.has_bytes)} given (WINDLET_JOB_MEMORY)`;
		}
		case 'disk': {
			const needs = stop.needs_bytes == null ? 'more free disk for its jobs' : `${formatBytes(stop.needs_bytes)} of free disk for its jobs`;
			return stop.has_bytes == null ? needs : `${needs}, ${formatBytes(stop.has_bytes)} free`;
		}
		case 'image_room': {
			if (stop.needs_bytes == null) return stop.has_bytes == null ? 'room to pull a larger image; the node does not say what it pulls' : `room to pull a larger image, ${formatBytes(stop.has_bytes)} now`;
			if (stop.has_bytes == null) return `room to pull an image of ${formatBytes(stop.needs_bytes)}; the node does not say what it pulls`;
			const [has, needs] = apart('image_room', stop.has_bytes, stop.needs_bytes);
			return `room to pull an image of ${needs}, ${has} now (WINDLET_IMAGE_BOUND, and free disk where its engine keeps images past WINDLET_DISK_FLOOR)`;
		}
		case 'download': {
			if (stop.needs_bytes == null) return stop.has_bytes == null ? 'a faster link; the node measured none' : `a faster link, ${formatBytes(stop.has_bytes)}/s measured`;
			if (stop.has_bytes == null) return `a link of ${formatBytes(stop.needs_bytes)}/s; the node measured none`;
			const [has, needs] = apart('download', stop.has_bytes, stop.needs_bytes);
			return `a link of ${needs}, ${has} measured`;
		}
		case 'compute':
			return stop.has_compute ? `${stop.needs_compute}, the device has ${stop.has_compute}` : `${stop.needs_compute}, which the device lacks`;
	}
}

export function deviceSizes(node: Pick<Node, 'devices' | 'sizes'>): DeviceSizeLine[] {
	const devices = new Map(node.devices.map((d) => [d.id, d]));
	return (node.sizes ?? []).flatMap((s) => {
		const device = devices.get(s.device);
		if (device === undefined || !device.compute.some((c) => c.api !== 'cpu')) return [];
		return [{ device: s.device, name: device.name, sellsAs: s.sells_as.at(-1) ?? null, next: s.next?.size ?? null, stops: (s.next?.stopped_by ?? []).map(stopText) }];
	});
}

export interface FloorCell {
	floor: NodeFloorName;
	text: string;
	met: boolean;
}

export interface FloorRow {
	size: string;
	met: boolean;
	cells: Partial<Record<NodeFloorName, FloorCell>>;
}

export const FLOOR_NAMES: NodeFloorName[] = ['host_memory', 'image_room', 'download'];

export const FLOOR_LABELS: Record<NodeFloorName, string> = {
	host_memory: 'Host memory',
	image_room: 'Image room',
	download: 'Link'
};

export const FLOOR_FIXES: Record<NodeFloorName, string> = {
	host_memory: "Give its jobs more of the machine's memory: WINDLET_JOB_MEMORY in the node's settings.",
	image_room:
		"Let it pull larger images: raise WINDLET_IMAGE_BOUND, and give the disk where its container engine keeps images more free room past WINDLET_DISK_FLOOR (move Docker's data root to a larger disk, or lower the floor).",
	download: 'Give it a faster connection to the internet; the node measures its link when it starts, so restart it after.'
};

function floorAmount(floor: NodeFloorName, bytes: number): string {
	return floor === 'download' ? `${formatBytes(bytes)}/s` : formatBytes(bytes);
}

/** The amount formatBytes's words stand for: its unit is chosen before it rounds, so 1 GiB less a little reads as 1,024 MiB. */
function shownBytes(bytes: number): number {
	const gib = bytes / 1024 ** 3;
	if (gib >= 1) {
		const digits = gib >= 10 ? 0 : 1;
		return (Math.round(gib * 10 ** digits) / 10 ** digits) * 1024 ** 3;
	}
	if (bytes >= 1024 ** 2) return Math.round(bytes / 1024 ** 2) * 1024 ** 2;
	if (bytes >= 1024) return Math.round(bytes / 1024) * 1024;
	return bytes;
}

/**
 * What a node has and what a floor needs, worded so two figures that differ never read the same, nor the lower as the higher:
 * rounded as everywhere while the rounded amounts keep their order; else both in the need's unit, with as many decimals as tell them apart.
 */
function apart(floor: NodeFloorName, has: number, needs: number): [string, string] {
	if (Math.sign(shownBytes(has) - shownBytes(needs)) === Math.sign(has - needs)) return [floorAmount(floor, has), floorAmount(floor, needs)];
	const [unit, name] = needs >= 1024 ** 3 ? [1024 ** 3, 'GiB'] : needs >= 1024 ** 2 ? [1024 ** 2, 'MiB'] : needs >= 1024 ? [1024, 'KiB'] : [1, 'B'];
	const suffix = floor === 'download' ? ` ${name}/s` : ` ${name}`;
	let exact: [string, string] = [`${formatNumber(has / unit, 0)}${suffix}`, `${formatNumber(needs / unit, 0)}${suffix}`];
	for (let digits = 1; digits <= 12 && exact[0] === exact[1]; digits++)
		exact = [`${formatNumber(has / unit, digits)}${suffix}`, `${formatNumber(needs / unit, digits)}${suffix}`];
	return exact;
}

function floorText(f: NodeFloor): string {
	if (f.has == null) return `not said of ${floorAmount(f.floor, f.needs)}`;
	const [has, needs] = apart(f.floor, f.has, f.needs);
	return `${has} of ${needs}`;
}

export function floorRows(node: Pick<Node, 'floors'>): FloorRow[] {
	return (node.floors ?? []).map((s) => ({
		size: s.size,
		met: s.met,
		cells: Object.fromEntries(
			s.floors.map((f) => [
				f.floor,
				{ floor: f.floor, met: f.met, text: floorText(f) }
			])
		)
	}));
}

export function floorsShown(rows: FloorRow[]): NodeFloorName[] {
	return FLOOR_NAMES.filter((name) => rows.some((r) => r.cells[name]));
}

export function floorsMissed(rows: FloorRow[]): NodeFloorName[] {
	return FLOOR_NAMES.filter((name) => rows.some((r) => r.cells[name] && !r.cells[name]!.met));
}
