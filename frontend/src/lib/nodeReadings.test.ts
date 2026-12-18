import { describe, expect, it } from 'vitest';
import type { Node } from './apiTypes';
import { keepNodeReadings, layNodeReadings, nodeReadingsOf, type NodeReadingsTold } from './nodeReadings';

const node: Node = {
	name: 'lab-a',
	state: 'up',
	status: 'open',
	driver: '580.95',
	registered_at: '2026-11-01T00:00:00Z',
	observed_at: '2026-11-07T00:00:05Z',
	devices: [],
	build: 'read',
	host_memory_bytes: 8
};

const told = (observed_at: string, heard: number, build = 'told'): NodeReadingsTold =>
	nodeReadingsOf({ node: 'lab-a', observed_at, driver: '580.95', devices: [], build, host_memory_bytes: 16, contract: 2, held: null }, heard)!;

describe('nodeReadingsOf', () => {
	it("keeps the read's value of a key the readings leave out, rather than inventing one", () => {
		const partial = nodeReadingsOf({ node: 'lab-a', observed_at: '2026-11-07T00:00:06Z', devices: [] }, 2)!;
		expect(partial).not.toHaveProperty('host_memory_bytes');
		expect(partial).not.toHaveProperty('draining');
		const [laid] = layNodeReadings([{ ...node, draining: true }], { 'lab-a': partial }, 1);
		expect(laid?.host_memory_bytes).toBe(8);
		expect(laid?.draining).toBe(true);
		expect(laid?.observed_at).toBe('2026-11-07T00:00:06Z');
	});

	it('reads what readings give of get-node\'s node, and nothing it cannot place', () => {
		const t = told('2026-11-07T00:00:06Z', 3);
		expect(t).toMatchObject({ node: 'lab-a', heard: 3, build: 'told', contract: 2, held: null });
		expect(t).not.toHaveProperty('state');
		expect(nodeReadingsOf({ node: 'lab-a', devices: [] }, 1)).toBeNull();
		expect(nodeReadingsOf({ observed_at: '2026-11-07T00:00:06Z', devices: [] }, 1)).toBeNull();
		expect(nodeReadingsOf({ node: 'lab-a', observed_at: 'soon', devices: [] }, 1)).toBeNull();
		expect(nodeReadingsOf(null, 1)).toBeNull();
	});

	it('reads the released build as it is told, so a machine falls behind on its page with no read again', () => {
		const of = (more: object) => nodeReadingsOf({ node: 'lab-a', observed_at: '2026-11-07T00:00:06Z', devices: [], ...more }, 1)!;
		expect(layNodeReadings([node], { 'lab-a': of({ wanted_build: 'out' }) }, 0)[0]?.wanted_build).toBe('out');
		expect(of({ wanted_build: null }).wanted_build).toBeNull();
		expect(of({})).not.toHaveProperty('wanted_build');
	});

	it("reads a node's image figures live as its readings come, and no size or floor, which no node is sold by", () => {
		const t = nodeReadingsOf(
			{ node: 'lab-a', observed_at: '2026-11-07T00:00:06Z', devices: [], sizes: [], floors: [], image_bound_bytes: 80, image_room_bytes: 5, download_bytes_per_second: null, download_measured_at: '2026-11-07T00:00:00Z' },
			1
		);
		expect(t).toMatchObject({ image_bound_bytes: 80, image_room_bytes: 5, download_bytes_per_second: null, download_measured_at: '2026-11-07T00:00:00Z' });
		expect(t).not.toHaveProperty('sizes');
		expect(t).not.toHaveProperty('floors');
	});
});

describe("nodeReadingsOf: what a node says of its settings", () => {
	const observed_at = '2026-11-07T00:00:06Z';
	const said = { values: { job_network: 1 }, pinned: ['cpus'], refused: { job_memory_bytes: 'past what the host can give' }, waiting: true };

	it('reads settings_said as the readings tell it, and lays it over the node', () => {
		const t = nodeReadingsOf({ node: 'lab-a', observed_at, devices: [], settings_said: said }, 1)!;
		expect(t.settings_said).toEqual(said);
		expect(layNodeReadings([node], { 'lab-a': t }, 0)[0]?.settings_said).toEqual(said);
	});

	it('reads null as a build that takes none', () => {
		expect(nodeReadingsOf({ node: 'lab-a', observed_at, devices: [], settings_said: null }, 1)).toMatchObject({ settings_said: null });
	});

	it("keeps the read's over readings that leave it out or tell it in a shape it cannot place", () => {
		const read = { ...node, settings_said: said };
		for (const bad of [undefined, 'yes', [], { values: {}, pinned: [], refused: {} }, { values: 1, pinned: [], refused: {}, waiting: false }]) {
			const t = nodeReadingsOf({ node: 'lab-a', observed_at, devices: [], ...(bad === undefined ? {} : { settings_said: bad }) }, 1)!;
			expect(t).not.toHaveProperty('settings_said');
			expect(layNodeReadings([read], { 'lab-a': t }, 0)[0]?.settings_said).toEqual(said);
		}
	});

	it('drops an entry it cannot read and keeps the rest', () => {
		const t = nodeReadingsOf({ node: 'lab-a', observed_at, devices: [], settings_said: { values: { cpus: 8, busy: 'on' }, pinned: ['cpus', 3], refused: { cpus: 'no', busy: 1 }, waiting: false } }, 1)!;
		expect(t.settings_said).toEqual({ values: { cpus: 8 }, pinned: ['cpus'], refused: { cpus: 'no' }, waiting: false });
	});
});

describe('keepNodeReadings', () => {
	it('keeps the latest readings of each node and never older ones', () => {
		const kept = keepNodeReadings({}, told('2026-11-07T00:00:06Z', 1));
		expect(keepNodeReadings(kept, told('2026-11-07T00:00:04Z', 2, 'older'))).toBe(kept);
		expect(keepNodeReadings(kept, told('2026-11-07T00:00:06Z', 3, 'again'))['lab-a']?.build).toBe('again');
	});
});

describe('layNodeReadings', () => {
	it('lays readings observed after the read over the node, keeping its state and status', () => {
		const [laid] = layNodeReadings([node], { 'lab-a': told('2026-11-07T00:00:06Z', 1) }, 5);
		expect(laid).toMatchObject({ name: 'lab-a', state: 'up', status: 'open', build: 'told', observed_at: '2026-11-07T00:00:06Z' });
		expect(laid?.host_memory_bytes).toBe(16);
		expect(laid).not.toHaveProperty('heard');
	});

	it('keeps the read where the readings told are older, or as old and heard before the read was asked for', () => {
		expect(layNodeReadings([node], { 'lab-a': told('2026-11-07T00:00:04Z', 9) }, 5)[0]).toBe(node);
		expect(layNodeReadings([node], { 'lab-a': told('2026-11-07T00:00:05Z', 5) }, 5)[0]).toBe(node);
	});

	it("takes the same readings told again after the read was asked for: the same figures told again", () => {
		expect(layNodeReadings([node], { 'lab-a': told('2026-11-07T00:00:05Z', 6) }, 5)[0]?.host_memory_bytes).toBe(16);
	});

	it('lays readings over a node not heard yet, and leaves other nodes alone', () => {
		const silent = { ...node, name: 'lab-b', observed_at: null };
		const other = { ...node, name: 'lab-c' };
		const laid = layNodeReadings([silent, other], { 'lab-b': { ...told('2026-11-07T00:00:01Z', 1), node: 'lab-b' } }, 0);
		expect(laid[0]?.observed_at).toBe('2026-11-07T00:00:01Z');
		expect(laid[1]).toBe(other);
	});
});
