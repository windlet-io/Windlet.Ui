import { describe, expect, it } from 'vitest';
import { nearestPoint, niceCeil, pathOf, segmentsOf } from './charts';

const T0 = Date.parse('2026-10-25T09:00:00Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();

describe('a series chart', () => {
	it('rounds the top of its axis up to a clean number', () => {
		expect(niceCeil(87)).toBe(100);
		expect(niceCeil(230)).toBe(250);
		expect(niceCeil(4.2)).toBe(5);
		expect(niceCeil(0)).toBe(1);
	});

	it('places each reading by its time across the run and its value up the axis', () => {
		const segments = segmentsOf([{ at: at(0), value: 0 }, { at: at(50), value: 50 }, { at: at(100), value: 100 }], { from: T0, to: T0 + 100_000 }, 100, 200, 100);
		expect(segments).toEqual([[{ x: 0, y: 100 }, { x: 100, y: 50 }, { x: 200, y: 0 }]]);
		expect(pathOf(segments[0] ?? [])).toBe('M0 100 L100 50 L200 0');
	});

	it('breaks the line where the device read nothing, never drawing across the gap', () => {
		const segments = segmentsOf([{ at: at(0), value: 10 }, { at: at(10), value: null }, { at: at(20), value: 30 }, { at: at(30), value: 40 }], { from: T0, to: T0 + 30_000 }, 100, 30, 100);
		expect(segments.map((s) => s.length)).toEqual([1, 2]);
	});

	it('keeps a reading outside the axis inside the plot', () => {
		const [segment] = segmentsOf([{ at: at(0), value: 150 }], { from: T0, to: T0 }, 100, 10, 100);
		expect(segment).toEqual([{ x: 0, y: 0 }]);
	});

	it('finds the reading nearest the pointer, skipping those with no value', () => {
		const points = [{ at: at(0), value: 1 }, { at: at(10), value: null }, { at: at(20), value: 3 }];
		expect(nearestPoint(points, { from: T0, to: T0 + 20_000 }, 100, 45)).toBe(0);
		expect(nearestPoint(points, { from: T0, to: T0 + 20_000 }, 100, 60)).toBe(2);
		expect(nearestPoint([{ at: at(0), value: null }], { from: T0, to: T0 }, 100, 0)).toBeNull();
	});
});
