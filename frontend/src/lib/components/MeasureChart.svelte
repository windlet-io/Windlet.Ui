<script lang="ts">
	import { axisOf, type Domain } from '#lib/charts.js';
	import InfoToggle from '#lib/components/InfoToggle.svelte';
	import SeriesChart from '#lib/components/SeriesChart.svelte';
	import { formatMetric, formatNumber } from '#lib/format.js';
	import { betterOf, type MetricChart } from '#lib/metrics.js';

	interface Props {
		chart: MetricChart;
		domain: Domain;
		best?: number | null;
	}

	let { chart, domain, best = null }: Props = $props();

	const id = $props.id();
	let shown = $state(false);
	const better = $derived(betterOf(chart));
</script>

<div class="measure">
	<SeriesChart
		title={chart.title}
		series={chart.series.map((m, i) => ({ label: m.label, points: m.points, color: m.color ?? (i === 0 ? 1 : 2) }))}
		{domain}
		range={axisOf(chart.series.flatMap((m) => m.points.map((p) => p.value ?? 0)))}
		format={formatMetric}
		formatX={(x) => `step ${formatNumber(x, 0)}`}
		mark={best !== null ? { x: best, label: `best, step ${formatNumber(best, 0)}` } : null}
		ends
	/>
	{#if chart.notes.length > 0}
		<p class="about muted">
			{#if better}<span>{better}</span>{/if}
			<InfoToggle {shown} controls={id} label={`What ${chart.title} measures`} ontoggle={() => (shown = !shown)} />
		</p>
		<dl {id} hidden={!shown}>
			{#each chart.notes as note (note.name)}
				<dt>{note.title} <code>{note.name}</code></dt>
				<dd>{note.description}</dd>
			{/each}
		</dl>
	{/if}
</div>

<style>
	.measure {
		display: grid;
		gap: 4px;
		min-width: 0;
	}

	.about {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 6px;
		margin: 0;
		font-size: 0.75rem;
	}

	dl {
		margin: 0;
		font-size: 0.8rem;
	}

	dt {
		color: var(--color-text-hi);
	}

	dt code {
		color: var(--color-text-lo);
		font-size: 0.72rem;
	}

	dd {
		margin: 0 0 6px;
		color: var(--color-text-med);
	}
</style>
