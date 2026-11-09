import { describe, expect, it } from 'vitest';
import { axisOf, nearestPoint, niceCeil, pathOf, segmentsOf } from './charts';

const T0 = Date.parse('2026-10-25T09:00:00Z');
const at = (s: number) => T0 + s * 1000;

describe('a series chart', () => {
	it('rounds the top of its axis up to a clean number', () => {
		expect(niceCeil(87)).toBe(100);
		expect(niceCeil(230)).toBe(250);
		expect(niceCeil(4.2)).toBe(5);
		expect(niceCeil(0)).toBe(1);
	});

	it('places each reading by its time across the run and its value up the axis', () => {
		const segments = segmentsOf([{ x: at(0), value: 0 }, { x: at(50), value: 50 }, { x: at(100), value: 100 }], { from: T0, to: T0 + 100_000 }, { min: 0, max: 100 }, 200, 100);
		expect(segments).toEqual([[{ x: 0, y: 100 }, { x: 100, y: 50 }, { x: 200, y: 0 }]]);
		expect(pathOf(segments[0] ?? [])).toBe('M0 100 L100 50 L200 0');
	});

	it('breaks the line where the device read nothing, never drawing across the gap', () => {
		const segments = segmentsOf([{ x: at(0), value: 10 }, { x: at(10), value: null }, { x: at(20), value: 30 }, { x: at(30), value: 40 }], { from: T0, to: T0 + 30_000 }, { min: 0, max: 100 }, 30, 100);
		expect(segments.map((s) => s.length)).toEqual([1, 2]);
	});

	it('keeps a reading outside the axis inside the plot', () => {
		const [segment] = segmentsOf([{ x: at(0), value: 150 }], { from: T0, to: T0 }, { min: 0, max: 100 }, 10, 100);
		expect(segment).toEqual([{ x: 0, y: 0 }]);
	});

	it('finds the reading nearest the pointer, skipping those with no value', () => {
		const points = [{ x: at(0), value: 1 }, { x: at(10), value: null }, { x: at(20), value: 3 }];
		expect(nearestPoint(points, { from: T0, to: T0 + 20_000 }, 100, 45)).toBe(0);
		expect(nearestPoint(points, { from: T0, to: T0 + 20_000 }, 100, 60)).toBe(2);
		expect(nearestPoint([{ x: at(0), value: null }], { from: T0, to: T0 }, 100, 0)).toBeNull();
	});

	it('places a value between the floor and the top of its axis, so a series that goes below zero still shows', () => {
		const [segment] = segmentsOf([{ x: 0, value: -1 }, { x: 1, value: 1 }], { from: 0, to: 1 }, { min: -1, max: 1 }, 10, 100);
		expect(segment).toEqual([{ x: 0, y: 100 }, { x: 10, y: 0 }]);
	});

	it('fits its axis to the values, both ends on clean steps, so a curve that moves little still shows its moves', () => {
		expect(axisOf([1.5, 5.2])).toEqual({ min: 1, max: 6 });
		expect(axisOf([2.1, 2.4])).toEqual({ min: 2.1, max: 2.4 });
		expect(axisOf([-0.3, 4.2])).toEqual({ min: -2, max: 6 });
		expect(axisOf([0.0002, 0.001])).toEqual({ min: 0.0002, max: 0.001 });
		expect(axisOf([3, 3])).toEqual({ min: 2, max: 4 });
		expect(axisOf([])).toEqual({ min: 0, max: 1 });
	});

	it('fits its axis to a run of hundreds of thousands of values without running out of stack', () => {
		const values = Array.from({ length: 300_000 }, (_, i) => 1 + (i % 7));
		expect(axisOf(values)).toEqual({ min: 0, max: 8 });
	});
});
