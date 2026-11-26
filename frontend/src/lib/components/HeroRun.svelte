<script lang="ts">
	import { axisOf } from '#lib/charts.js';
	import { formatMetric, formatNumber } from '#lib/format.js';
	import { HERO_FROM, HERO_RUN } from '#lib/landing.js';
	import SeriesChart from './SeriesChart.svelte';

	const readings = HERO_RUN.readings.filter(([step]) => step >= HERO_FROM);
	const loss = readings.map(([step, value]) => ({ x: step, value }));
	const validation = readings.map(([step, , value]) => ({ x: step, value }));
	const best = readings.reduce((low, r) => (r[2] < low[2] ? r : low));
	const last = readings[readings.length - 1]!;
	const domain = { from: HERO_FROM, to: last[0] };
	const range = axisOf(readings.flatMap(([, l, v]) => [l, v]));
</script>

<figure class="hero-run">
	<div class="bar">
		<span class="state"><span class="dot" aria-hidden="true"></span>Training</span>
		<span class="card">{HERO_RUN.model}</span>
		<span class="steps">step {formatNumber(last[0], 0)} of {formatNumber(HERO_RUN.steps, 0)}</span>
	</div>
	<SeriesChart
		title="loss"
		series={[
			{ label: 'loss', points: loss, color: 1 },
			{ label: 'val_loss', points: validation, color: 2 }
		]}
		{domain}
		{range}
		format={formatMetric}
		formatX={(x) => `step ${formatNumber(x, 0)}`}
		mark={{ x: best[0], label: `best, step ${formatNumber(best[0], 0)}` }}
	/>
	<figcaption>
		A real run's Training tab: a small GPT on Shakespeare. The validation loss is lowest at step {formatNumber(best[0], 0)}, then turns up
		while the training loss keeps falling. The run keeps the best weights.
	</figcaption>
</figure>

<style>
	.hero-run {
		margin: 0;
		display: grid;
		gap: 10px;
		padding: 14px 16px 16px;
		border: 1px solid var(--color-border);
		border-radius: 10px;
		background: var(--color-surface-subtle);
		min-width: 0;
	}

	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 14px;
		font-size: 0.82rem;
		color: var(--color-text-lo);
	}

	.state {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-weight: 600;
		color: var(--color-accent);
	}

	.dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--color-accent);
	}

	.card {
		font-weight: 600;
		color: var(--color-text-hi);
	}

	figcaption {
		font-size: 0.82rem;
		line-height: 1.5;
		color: var(--color-text-lo);
	}
</style>
