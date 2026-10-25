export interface SeriesPoint {
	at: string;
	value: number | null;
}

export interface Domain {
	from: number;
	to: number;
}

export interface XY {
	x: number;
	y: number;
}

export function niceCeil(value: number): number {
	if (!(value > 0)) return 1;
	const power = 10 ** Math.floor(Math.log10(value));
	for (const step of [1, 2, 2.5, 5, 10]) if (value <= step * power) return step * power;
	return 10 * power;
}

function xOf(at: string, domain: Domain, width: number): number {
	const span = domain.to - domain.from;
	if (span <= 0) return 0;
	return Math.min(width, Math.max(0, ((Date.parse(at) - domain.from) / span) * width));
}

const round = (n: number) => Math.round(n * 100) / 100;

export function segmentsOf(points: SeriesPoint[], domain: Domain, max: number, width: number, height: number): XY[][] {
	const segments: XY[][] = [];
	let current: XY[] = [];
	for (const p of points) {
		if (p.value === null) {
			if (current.length) segments.push(current);
			current = [];
			continue;
		}
		const ratio = max > 0 ? Math.min(1, Math.max(0, p.value / max)) : 0;
		current.push({ x: round(xOf(p.at, domain, width)), y: round(height - ratio * height) });
	}
	if (current.length) segments.push(current);
	return segments;
}

export function pathOf(segment: XY[]): string {
	return segment.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
}

export function nearestPoint(points: SeriesPoint[], domain: Domain, width: number, x: number): number | null {
	let best: number | null = null;
	let distance = Infinity;
	points.forEach((p, i) => {
		if (p.value === null) return;
		const d = Math.abs(xOf(p.at, domain, width) - x);
		if (d < distance) {
			distance = d;
			best = i;
		}
	});
	return best;
}
