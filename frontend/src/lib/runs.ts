import type { RunArgument, TemplateMeasure, TrainingRun } from './apiTypes';
import type { Domain } from './charts';
import { shortId } from './format';
import type { MetricChart, SeriesColor } from './metrics';

export const RUNS_COMPARED_MAX = 6;
export const TRAINING_RUNS_LISTED = 20;

export function templatesOf(runs: TrainingRun[]): string[] {
	return [...new Set(runs.flatMap((r) => (r.template ? [r.template] : [])))];
}

export function templateIn(runs: TrainingRun[], chosen: string | null): string {
	if (chosen !== null && runs.some((r) => r.template === chosen)) return chosen;
	const newest = runs.filter((r) => r.template).reduce<TrainingRun | null>((a, r) => (a === null || (r.ended_at ?? r.queued_at) > (a.ended_at ?? a.queued_at) ? r : a), null);
	return newest?.template ?? '';
}

export function firstPicks(runs: TrainingRun[]): string[] {
	return runs.slice(0, 2).map((r) => r.order);
}

export interface Picks {
	template: string;
	orders: string[];
}

export function picksIn(listed: TrainingRun[], template: string, picks: Picks | null): string[] {
	return picks === null || picks.template !== template ? firstPicks(listed) : picks.orders.filter((o) => listed.some((r) => r.order === o));
}

export function togglePick(picked: string[], order: string): string[] {
	if (picked.includes(order)) return picked.filter((o) => o !== order);
	return picked.length < RUNS_COMPARED_MAX ? [...picked, order] : picked;
}

function shown(argument: RunArgument): string {
	const value = argument.value ?? 'unset';
	return value.startsWith('/input/') ? value.slice(value.lastIndexOf('/') + 1) : value;
}

export function differingOf(runs: TrainingRun[]): string[] {
	const flags = [...new Set(runs.flatMap((r) => r.arguments.map((a) => a.flag)))];
	return flags.filter((flag) => new Set(runs.map((r) => r.arguments.find((a) => a.flag === flag)?.value ?? null)).size > 1);
}

export function labelsOf(runs: TrainingRun[]): Map<string, string> {
	const differing = differingOf(runs);
	const said = runs.map((r) => {
		const parts = differing.flatMap((flag) => {
			const argument = r.arguments.find((a) => a.flag === flag);
			return argument ? [`${argument.title} ${shown(argument)}`] : [];
		});
		return parts.length > 0 ? parts.join(' · ') : r.name;
	});
	return new Map(runs.map((r, i) => [r.order, said.filter((s) => s === said[i]).length > 1 ? `${said[i]} (${shortId(r.order)})` : said[i]!]));
}

export function colorOf(index: number): SeriesColor {
	return ((index % RUNS_COMPARED_MAX) + 1) as SeriesColor;
}

export function stepsOf(runs: TrainingRun[]): Domain {
	const steps = runs.flatMap((r) => r.points.map((p) => p.step));
	return steps.length === 0 ? { from: 0, to: 0 } : { from: Math.min(...steps), to: Math.max(...steps) };
}

export function runChartsOf(runs: TrainingRun[], measures: TemplateMeasure[] = []): MetricChart[] {
	const labels = labelsOf(runs);
	const said = new Map(measures.map((m) => [m.name, m]));
	const printed = [...new Set(runs.flatMap((r) => r.points.flatMap((p) => Object.keys(p.values))))];
	const names = [...measures.map((m) => m.name).filter((n) => printed.includes(n)), ...printed.filter((n) => !said.has(n))];
	return names.map((name) => {
		const measure = said.get(name);
		return {
			name,
			title: measure?.title ?? name,
			series: runs.flatMap((r, i) =>
				r.points.some((p) => name in p.values)
					? [{ name: r.order, label: labels.get(r.order)!, color: colorOf(i), points: r.points.filter((p) => name in p.values).map((p) => ({ x: p.step, value: p.values[name]! })) }]
					: []
			),
			notes: measure ? [measure] : [],
			aside: measures.length > 0 && !measure?.better
		};
	});
}
