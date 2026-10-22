<script lang="ts">
	import { BarChart } from 'layerchart';
	import type { DayPoint } from '#lib/numbers.js';

	interface Props {
		points: DayPoint[];
		value: 'cost' | 'hours';
		label: string;
		color: string;
		format: (v: number) => string;
	}

	let { points, value, label, color, format }: Props = $props();

	const data = $derived(points.map((p) => ({ day: p.day.slice(5), value: p[value] })));
</script>

<figure class="chart">
	<figcaption class="caption">{label}</figcaption>
	<div class="plot">
		<BarChart {data} x="day" y="value" series={[{ key: 'value', label, color }]} padding={{ left: 44, bottom: 24, top: 8, right: 8 }} />
	</div>
	<table class="sr-only">
		<caption>{label}</caption>
		<tbody>
			{#each points as p (p.day)}
				<tr><th scope="row">{p.day}</th><td>{format(p[value])}</td></tr>
			{/each}
		</tbody>
	</table>
</figure>

<style>
	.chart {
		margin: 0;
		min-width: 0;
		--color-surface-content: var(--color-text-med);
		--color-surface-100: var(--color-card-bg);
		--color-surface-300: var(--color-border);
		--color-primary: var(--color-accent);
	}

	.caption {
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--color-text-lo);
		margin-bottom: 6px;
	}

	.plot {
		height: 200px;
		width: 100%;
		font-size: 11px;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
