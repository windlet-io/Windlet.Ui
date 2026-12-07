import type { JobLogLine, OrderTemplate, TemplateMeasure } from './apiTypes';
import type { SeriesPoint } from './charts';

export const METRICS_PREFIX = 'windlet-training/1 ';
export const METRIC_LINE_MAX = 4096;
export const METRIC_NAMES_MAX = 12;
export const VALIDATION = 'val_';
export const BEST_BY = 'val_loss';

const NAME = /^[a-z][a-z0-9_]{0,31}$/;

export interface MetricPoint {
	step: number;
	values: Record<string, number>;
}

export interface MetricsRead {
	next: number;
	partial: string;
	overlong: boolean;
	names: string[];
	points: MetricPoint[];
}

export type SeriesColor = 1 | 2 | 3 | 4 | 5 | 6;

export interface MetricSeries {
	name: string;
	label: string;
	points: SeriesPoint[];
	color?: SeriesColor;
}

export interface MetricChart {
	name: string;
	title: string;
	series: MetricSeries[];
	notes: TemplateMeasure[];
	aside: boolean;
}

export interface Best {
	step: number;
	value: number;
	past: number;
	last: number;
}

export function emptyMetrics(): MetricsRead {
	return { next: -1, partial: '', overlong: false, names: [], points: [] };
}

export function metricLineOf(text: string): MetricPoint | null {
	const line = text.endsWith('\r') ? text.slice(0, -1) : text;
	if (line.length > METRIC_LINE_MAX || !line.startsWith(METRICS_PREFIX)) return null;
	let data: unknown;
	try {
		data = JSON.parse(line.slice(METRICS_PREFIX.length));
	} catch {
		return null;
	}
	if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
	const { step, ...rest } = data as Record<string, unknown>;
	if (typeof step !== 'number' || !Number.isSafeInteger(step) || step < 0) return null;
	const values: Record<string, number> = {};
	for (const [name, value] of Object.entries(rest)) if (NAME.test(name) && typeof value === 'number' && Number.isFinite(value)) values[name] = value;
	return Object.keys(values).length > 0 ? { step, values } : null;
}

function keep(read: MetricsRead, point: MetricPoint): void {
	for (const name of Object.keys(point.values)) if (!read.names.includes(name) && read.names.length < METRIC_NAMES_MAX) read.names.push(name);
	const values = Object.fromEntries(Object.entries(point.values).filter(([name]) => read.names.includes(name)));
	if (Object.keys(values).length === 0) return;
	const points = read.points;
	let lo = 0;
	let hi = points.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (points[mid]!.step < point.step) lo = mid + 1;
		else hi = mid;
	}
	const at = points[lo];
	if (at && at.step === point.step) points[lo] = { step: point.step, values: { ...at.values, ...values } };
	else points.splice(lo, 0, { step: point.step, values });
}

export function takeMetrics(read: MetricsRead, lines: JobLogLine[]): MetricsRead {
	const fresh = lines.filter((l) => l.seq > read.next);
	if (fresh.length === 0) return read;
	const next: MetricsRead = { ...read, names: [...read.names], points: [...read.points] };
	for (const piece of fresh) {
		if (piece.seq !== next.next + 1) {
			next.partial = '';
			next.overlong = true;
		}
		next.next = piece.seq;
		if (piece.stream !== 'out') continue;
		const parts = piece.text.split('\n');
		const tail = parts.pop()!;
		for (const part of parts) {
			const whole = next.overlong ? '' : next.partial + part;
			next.partial = '';
			next.overlong = false;
			const point = metricLineOf(whole);
			if (point) keep(next, point);
		}
		if (next.overlong) continue;
		next.partial += tail;
		if (next.partial.length > METRIC_LINE_MAX) {
			next.partial = '';
			next.overlong = true;
		}
	}
	return next;
}

export function keepLines(read: MetricsRead, lines: JobLogLine[]): MetricsRead {
	const points = lines.flatMap((l) => l.text.split('\n').flatMap((text) => metricLineOf(text) ?? []));
	if (points.length === 0) return read;
	const next: MetricsRead = { ...read, names: [...read.names], points: [...read.points] };
	for (const point of points) keep(next, point);
	return next;
}

export function measuresFor(image: string | null | undefined, templates: OrderTemplate[]): TemplateMeasure[] {
	if (!image) return [];
	return templates.find((t) => t.image === image && (t.measures?.length ?? 0) > 0)?.measures ?? [];
}

export function metricChartsOf(read: MetricsRead, measures: TemplateMeasure[] = []): MetricChart[] {
	const said = new Map(measures.map((m) => [m.name, m]));
	const seriesOf = (name: string): MetricSeries => ({
		name,
		label: said.get(name)?.title ?? name,
		points: read.points.filter((p) => name in p.values).map((p) => ({ x: p.step, value: p.values[name]! }))
	});
	const charts: MetricChart[] = [];
	for (const name of read.names) {
		const validates = name.startsWith(VALIDATION) ? name.slice(VALIDATION.length) : null;
		if (validates !== null && read.names.includes(validates)) continue;
		const validation = `${VALIDATION}${name}`;
		const drawn = read.names.includes(validation) ? [seriesOf(name), seriesOf(validation)] : [seriesOf(name)];
		const series = new Set(drawn.map((s) => s.label)).size === drawn.length ? drawn : drawn.map((s) => ({ ...s, label: s.name }));
		const notes = series.flatMap((s) => said.get(s.name) ?? []);
		charts.push({ name, title: series.length === 1 ? series[0]!.label : name, series, notes, aside: measures.length > 0 && !notes.some((m) => m.better !== null) });
	}
	return charts;
}

export function drawnOf(chart: MetricChart): { label: string; points: SeriesPoint[]; color: SeriesColor }[] {
	return chart.series.map((m, i) => ({ label: m.label, points: m.points, color: m.color ?? (i === 0 ? 1 : 2) }));
}

export function betterOf(chart: MetricChart): string | null {
	const ways = [...new Set(chart.notes.flatMap((m) => m.better ?? []))];
	return ways.length === 1 ? `${ways[0]} is better` : null;
}

export function bestOf(read: MetricsRead): Best | null {
	let best: { step: number; value: number } | null = null;
	let last: { step: number; value: number } | null = null;
	for (const p of read.points) {
		const value = p.values[BEST_BY];
		if (value === undefined) continue;
		last = { step: p.step, value };
		if (best === null || value < best.value) best = last;
	}
	if (best === null || last === null) return null;
	return { ...best, past: last.step - best.step, last: last.value };
}
