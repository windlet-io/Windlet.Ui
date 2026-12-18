import type { Device, Node, NodeState, NodeStatus, Order, OwnModel } from './apiTypes';
import { whyNoRoom } from './menu';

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

export const IDLE_NOTICE = 'Nothing has been placed on this node since then. If it is a machine you rent, its provider charges for it until it is deleted: when you are done with it, ask your agent to give it back, which closes and retires the node, then deletes the machine at the provider.';

export function idleSince(node: Pick<Node, 'state' | 'status' | 'idle_since'>): string | null {
	return node.status === 'open' && node.state === 'up' && typeof node.idle_since === 'string' && node.idle_since.length > 0 ? node.idle_since : null;
}

export function newerBuildOf(node: Pick<Node, 'status' | 'build' | 'wanted_build' | 'failed_build'>): string | null {
	const wanted = node.wanted_build;
	if (!node.build || !wanted || node.status === 'retired') return null;
	return wanted === node.build || wanted === node.failed_build ? null : wanted;
}

export function shortBuild(build: string | null | undefined): string | null {
	return build ? build.slice(0, 7) : null;
}

export function retiredApart<T extends Pick<Node, 'status'>>(nodes: T[]): { serving: T[]; retired: T[] } {
	return { serving: nodes.filter((n) => n.status !== 'retired'), retired: nodes.filter((n) => n.status === 'retired') };
}

export function shortDeviceId(id: string): string {
	return id.length > 14 ? `${id.slice(0, 12)}…` : id;
}

export function cardsOf(devices: Pick<Device, 'compute' | 'availability'>[]): { cards: number; held: number } {
	const cards = devices.filter((d) => d.compute.some((c) => c.api !== 'cpu'));
	return { cards: cards.length, held: cards.filter((d) => d.availability?.state === 'busy').length };
}

export function heldText(held: number): string {
	return held === 0 ? 'none held by its owner' : `${held} held by its owner`;
}

export const NOT_UP: Record<Exclude<NodeState, 'up'>, string> = {
	registered: 'not heard yet: no order is placed on it',
	lost: 'lost: no order is placed on it'
};

export function ordersBlocked(node: Pick<Node, 'state' | 'status' | 'held' | 'draining'>): string | null {
	return nodeBadge(node).noOrders ?? (node.state === 'up' ? null : NOT_UP[node.state]);
}

export function nodeDetails(node: Pick<Node, 'registered_at' | 'driver' | 'build' | 'contract'>, date: (iso: string) => string): string[] {
	return [
		`registered ${date(node.registered_at)}`,
		...(node.driver ? [`driver ${node.driver}`] : []),
		...(node.build ? [`build ${shortBuild(node.build)}`] : []),
		...(node.contract != null ? [`contract ${node.contract}`] : [])
	];
}

export type CardState = 'free' | 'full' | 'running' | 'starting' | 'held' | 'blocked';

export const NO_ROOM = 'no room now: the machine holds no more jobs, so an order queues';

export interface MachineCard {
	id: string;
	model: string;
	memory_bytes: number;
	now: CardState;
	why: string | null;
	order: Order | null;
	firstOfModel: boolean;
}

export interface Machine {
	node: Node;
	badge: NodeBadge;
	blocked: string | null;
	cards: MachineCard[];
	busy: number;
}

function isCard(d: Pick<Device, 'compute'>): boolean {
	return d.compute.some((c) => c.api !== 'cpu');
}

function noRoomOf(model: string, own: OwnModel[] | null): string | null {
	const m = own?.find((o) => o.model === model);
	if (!m || m.devices_free > 0) return null;
	return whyNoRoom(m.short_of) ? `no room now: ${whyNoRoom(m.short_of)}, so an order queues` : NO_ROOM;
}

function cardOf(node: Node, d: Device, firstOfModel: boolean, placed: Order[], blocked: string | null, own: OwnModel[] | null): MachineCard {
	const on = placed.filter((o) => o.node === node.name && o.device === d.id);
	const order = on.find((o) => o.phase === 'running') ?? on[0] ?? null;
	const card = { id: d.id, model: d.name, memory_bytes: d.memory.total_bytes, why: null, order, firstOfModel };
	if (order) return { ...card, now: order.phase === 'running' ? 'running' : 'starting' };
	if (blocked) return { ...card, now: 'blocked', why: blocked };
	if (d.availability?.state === 'busy') return { ...card, now: 'held' };
	const full = noRoomOf(d.name, own);
	return full ? { ...card, now: 'full', why: full } : { ...card, now: 'free' };
}

export function machinesWithCards(nodes: Node[], orders: Order[], own: OwnModel[] | null = null): Machine[] {
	const placed = orders.filter((o) => o.phase !== 'ended' && o.node && o.device);
	return nodes
		.filter((n) => n.status !== 'retired')
		.map((node) => {
			const blocked = ordersBlocked(node);
			const devices = node.devices.filter(isCard);
			const cards = devices.map((d, i) => cardOf(node, d, devices.findIndex((e) => e.name === d.name) === i, placed, blocked, own));
			return { node, badge: nodeBadge(node), blocked, cards, busy: cards.filter((c) => c.now === 'running' || c.now === 'starting').length };
		})
		.sort((a, b) => Number(b.cards.length > 0) - Number(a.cards.length > 0) || Number(b.node.state === 'up') - Number(a.node.state === 'up') || a.node.name.localeCompare(b.node.name));
}

export function nodesShown(held: Node[], read: { nodes: Node[]; nodesUnavailable?: boolean } | null | undefined): Node[] {
	if (!read) return held;
	return read.nodesUnavailable ? held : read.nodes;
}

export function cardModels(node: Pick<Node, 'devices'>): string[] {
	return [...new Set(node.devices.filter(isCard).map((d) => d.name))];
}

export const SEARCH_FROM = 6;

export interface MachineGroups {
	tiles: Machine[];
	waiting: Machine[];
	away: Machine[];
}

export function appliedQuery(machines: number, query: string): string {
	return machines > SEARCH_FROM ? query.trim() : '';
}

export function matchesMachine(m: Machine, query: string): boolean {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const text = [m.node.name, ...m.cards.map((c) => c.model)].join(' ').toLowerCase();
	return words.every((w) => text.includes(w));
}

export function machineGroups(machines: Machine[], query = ''): MachineGroups {
	const shown = machines.filter((m) => matchesMachine(m, query));
	return {
		tiles: shown.filter((m) => m.node.state !== 'lost' && m.cards.length > 0),
		waiting: shown.filter((m) => m.node.state === 'registered' && m.cards.length === 0),
		away: shown.filter((m) => m.node.state === 'lost' || (m.node.state === 'up' && m.cards.length === 0))
	};
}
