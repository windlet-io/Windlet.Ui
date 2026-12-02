<script lang="ts">
	import type { TemplateMeasure } from '#lib/apiTypes.js';
	import ChartGrid from '#lib/components/ChartGrid.svelte';
	import MeasureChart from '#lib/components/MeasureChart.svelte';
	import { formatDate, formatMetric, formatNumber } from '#lib/format.js';
	import { bestOf, BEST_BY, metricChartsOf, type MetricChart, type MetricsRead } from '#lib/metrics.js';

	interface Props {
		read: MetricsRead;
		measures?: TemplateMeasure[];
		keptUntil?: string | null;
	}

	let { read, measures = [], keptUntil = null }: Props = $props();

	const charts = $derived(metricChartsOf(read, measures));
	const best = $derived(bestOf(read));
	const bestLabel = $derived(measures.find((m) => m.name === BEST_BY)?.title ?? BEST_BY);
	const domain = $derived({ from: read.points[0]?.step ?? 0, to: read.points.at(-1)?.step ?? 0 });
</script>

{#snippet grid(list: MetricChart[])}
	<ChartGrid>
		{#each list as chart (chart.name)}
			<MeasureChart {chart} {domain} best={best && chart.series.some((m) => m.name === BEST_BY) ? best.step : null} />
		{/each}
	</ChartGrid>
{/snippet}

{#if best}
	<p class="best muted">
		{bestLabel}: lowest {formatMetric(best.value)} at step {formatNumber(best.step, 0)}{best.past > 0 ? `; ${formatNumber(best.past, 0)} steps later, at its last, it was ${formatMetric(best.last)}` : ''}.
	</p>
{/if}
{#if keptUntil}<p class="kept muted">Kept until {formatDate(keptUntil)}, also after the logs are deleted.</p>{/if}
{@render grid(charts.filter((c) => !c.aside))}
{#if charts.some((c) => c.aside)}
	<details>
		<summary>Settings and other readings</summary>
		{@render grid(charts.filter((c) => c.aside))}
	</details>
{/if}

<style>
	.best,
	.kept {
		margin: 0 0 12px;
		font-size: 0.85rem;
	}

	details {
		margin-top: 18px;
	}

	summary {
		cursor: pointer;
		font-size: 0.85rem;
		color: var(--color-text-med);
		padding: 4px 0 12px;
	}

	summary:hover {
		color: var(--color-text-hi);
	}
</style>
