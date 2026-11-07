import type { Device, DeviceSizes, Node } from './apiTypes';

/** What a node's readings give of get-node's node: the fields the account's stream tells as NodeReadings (spec#280). */
export type NodeReadingsFields = Pick<Node, 'driver' | 'devices' | 'host_memory_bytes' | 'sizes' | 'build' | 'draining' | 'contract' | 'held' | 'failed_build'>;

/** One of the account's own nodes' readings as its stream told them, and when the browser heard them, by the order heard in. */
export interface NodeReadingsTold extends NodeReadingsFields {
	node: string;
	observed_at: string;
	heard: number;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

export function nodeReadingsOf(data: unknown, heard: number): NodeReadingsTold | null {
	if (!data || typeof data !== 'object') return null;
	const d = data as Record<string, unknown>;
	if (typeof d.node !== 'string' || d.node === '' || typeof d.observed_at !== 'string' || Number.isNaN(Date.parse(d.observed_at)) || !Array.isArray(d.devices)) return null;
	return {
		node: d.node,
		observed_at: d.observed_at,
		heard,
		driver: str(d.driver),
		devices: d.devices as Device[],
		host_memory_bytes: num(d.host_memory_bytes),
		sizes: Array.isArray(d.sizes) ? (d.sizes as DeviceSizes[]) : [],
		build: str(d.build),
		draining: d.draining === true,
		contract: num(d.contract),
		held: str(d.held),
		failed_build: str(d.failed_build)
	};
}

/** Keeps a node's latest readings told; readings older than those kept are none of its news. */
export function keepNodeReadings(kept: Record<string, NodeReadingsTold>, told: NodeReadingsTold): Record<string, NodeReadingsTold> {
	const was = kept[told.node];
	if (was && Date.parse(told.observed_at) < Date.parse(was.observed_at)) return kept;
	return { ...kept, [told.node]: told };
}

/**
 * Lays each node's readings told over the node as the page read it, where they are newer: observed later, or observed at the same
 * time and heard after the read was asked for (a menu that moved its sizes tells the same readings again). Its state and status stay
 * the read's and the facts': the readings never carry them.
 */
export function layNodeReadings<T extends Node>(nodes: T[], told: Record<string, NodeReadingsTold>, askedAt: number): T[] {
	return nodes.map((n) => {
		const t = told[n.name];
		if (!t) return n;
		const theirs = Date.parse(t.observed_at);
		const mine = n.observed_at ? Date.parse(n.observed_at) : Number.NEGATIVE_INFINITY;
		if (theirs < mine || (theirs === mine && t.heard <= askedAt)) return n;
		const { node: _node, heard: _heard, ...fields } = t;
		return { ...n, ...fields };
	});
}
