import type { Device, DeviceSizes, Node, NodeSettingsSaid, SizeFloors } from './apiTypes';

export type NodeReadingsFields = Pick<
	Node,
	'driver' | 'devices' | 'host_memory_bytes' | 'sizes' | 'floors' | 'image_bound_bytes' | 'image_room_bytes' | 'download_bytes_per_second' | 'download_measured_at' | 'build' | 'draining' | 'contract' | 'held' | 'failed_build' | 'settings_said'
>;

export interface NodeReadingsTold extends Partial<NodeReadingsFields> {
	node: string;
	observed_at: string;
	devices: Device[];
	heard: number;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

function settingsSaidOf(v: unknown): NodeSettingsSaid | null | undefined {
	if (v === null) return null;
	if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
	const { values, pinned, refused, waiting } = v as Record<string, unknown>;
	if (!values || typeof values !== 'object' || !Array.isArray(pinned) || !refused || typeof refused !== 'object' || typeof waiting !== 'boolean') return undefined;
	return {
		values: Object.fromEntries(Object.entries(values).filter((e): e is [string, number] => num(e[1]) !== null)),
		pinned: pinned.filter((p): p is string => typeof p === 'string'),
		refused: Object.fromEntries(Object.entries(refused).filter((e): e is [string, string] => typeof e[1] === 'string')),
		waiting
	};
}

export function nodeReadingsOf(data: unknown, heard: number): NodeReadingsTold | null {
	if (!data || typeof data !== 'object') return null;
	const d = data as Record<string, unknown>;
	if (typeof d.node !== 'string' || d.node === '' || typeof d.observed_at !== 'string' || Number.isNaN(Date.parse(d.observed_at)) || !Array.isArray(d.devices)) return null;
	const told: NodeReadingsTold = { node: d.node, observed_at: d.observed_at, heard, devices: d.devices as Device[] };
	if ('driver' in d) told.driver = str(d.driver);
	if ('host_memory_bytes' in d) told.host_memory_bytes = num(d.host_memory_bytes);
	if (Array.isArray(d.sizes)) told.sizes = d.sizes as DeviceSizes[];
	if (Array.isArray(d.floors)) told.floors = d.floors as SizeFloors[];
	if ('image_bound_bytes' in d) told.image_bound_bytes = num(d.image_bound_bytes);
	if ('image_room_bytes' in d) told.image_room_bytes = num(d.image_room_bytes);
	if ('download_bytes_per_second' in d) told.download_bytes_per_second = num(d.download_bytes_per_second);
	if ('download_measured_at' in d) told.download_measured_at = str(d.download_measured_at);
	if ('build' in d) told.build = str(d.build);
	if (typeof d.draining === 'boolean') told.draining = d.draining;
	if ('contract' in d) told.contract = num(d.contract);
	if ('held' in d) told.held = str(d.held);
	if ('failed_build' in d) told.failed_build = str(d.failed_build);
	const said = settingsSaidOf(d.settings_said);
	if (said !== undefined) told.settings_said = said;
	return told;
}

export function keepNodeReadings(kept: Record<string, NodeReadingsTold>, told: NodeReadingsTold): Record<string, NodeReadingsTold> {
	const was = kept[told.node];
	if (was && Date.parse(told.observed_at) < Date.parse(was.observed_at)) return kept;
	return { ...kept, [told.node]: told };
}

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
