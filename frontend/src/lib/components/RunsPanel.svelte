<script lang="ts">
	import { onMount } from 'svelte';
	import type { TrainingRun, TrainingRuns } from '#lib/apiTypes.js';
	import ChartGrid from '#lib/components/ChartGrid.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MeasureChart from '#lib/components/MeasureChart.svelte';
	import { formatClock, formatDate, formatMetric, formatNumber, shortId } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { BEST_BY, type MetricChart } from '#lib/metrics.js';
	import { accountHref } from '#lib/navItems.js';
	import { colorOf, labelsOf, OWN_GROUPS_READ, OWN_RUNS_LISTED, picksIn, runChartsOf, RUNS_COMPARED_MAX, stepsOf, templateIn, templatesOf, TRAINING_RUNS_LISTED, togglePick } from '#lib/runs.js';

	interface Props {
		accountId: string;
	}

	let { accountId }: Props = $props();

	const res = new OwnResource<TrainingRuns>();
	const runsPath = $derived(accountHref(accountId, 'playground/runs'));

	let chosenTemplate = $state<string | null>(null);
	let picks = $state<Record<string, string[]>>({});

	onMount(() => {
		void res.load(() => runsPath);
		return () => res.dispose();
	});

	res.rereadOnRunEdges();

	const runs = $derived(res.data?.runs ?? []);
	const templates = $derived(templatesOf(runs));
	const template = $derived(templateIn(runs, chosenTemplate));
	const titleOf = (name: string) => res.data?.templates.find((t) => t.name === name)?.title ?? name;
	const listed = $derived(runs.filter((r) => r.template === template));
	const picked = $derived(picksIn(listed, picks[template]));
	const chosen = $derived(picked.flatMap((o) => listed.find((r) => r.order === o) ?? []));
	const measures = $derived(res.data?.templates.find((t) => t.name === template)?.measures ?? []);
	const labels = $derived(labelsOf(chosen));
	const charts = $derived(runChartsOf(chosen, measures));
	const domain = $derived(stepsOf(chosen));
	const bestLabel = $derived(measures.find((m) => m.name === BEST_BY)?.title ?? BEST_BY);

	function pickTemplate(name: string): void {
		chosenTemplate = name;
	}

	const bestOf = (r: TrainingRun) => (r.best ? `${bestLabel} lowest ${formatMetric(r.best.value)} at step ${formatNumber(r.best.step, 0)}` : r.points.length === 0 ? 'no training lines kept' : `no ${BEST_BY}`);
</script>

{#snippet grid(list: MetricChart[])}
	<ChartGrid>
		{#each list as chart (chart.name)}
			<MeasureChart {chart} {domain} />
		{/each}
	</ChartGrid>
{/snippet}

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(() => runsPath)} signInBody="Sign in to compare your runs." />

{#if res.data}
	<ContentCard title="Your runs" subtitle={`Each template's newest ${TRAINING_RUNS_LISTED} runs that finished or were stopped, and of your own images the newest ${OWN_GROUPS_READ} that printed training lines, ${OWN_RUNS_LISTED} runs each. Pick up to ${RUNS_COMPARED_MAX} of one: their curves are laid over each other, each named by the settings it ran with that the others did not.`}>
		{#if listed.length === 0}
			<EmptyState title="No run yet" description="Train under Train: each run that finishes or is stopped shows here, to compare with the others." />
		{:else}
			{#if templates.length > 1}
				<label class="template">
					<span>Template</span>
					<select value={template} onchange={(e) => pickTemplate(e.currentTarget.value)}>
						{#each templates as name (name)}<option value={name}>{titleOf(name)}</option>{/each}
					</select>
				</label>
			{/if}
			<ul class="runs">
				{#each listed as r (r.order)}
					{@const at = picked.indexOf(r.order)}
					<li>
						<label class="run" class:picked={at >= 0} class:full={at < 0 && picked.length >= RUNS_COMPARED_MAX}>
							<input type="checkbox" checked={at >= 0} disabled={at < 0 && picked.length >= RUNS_COMPARED_MAX} onchange={() => (picks = { ...picks, [template]: togglePick(picked, r.order) })} />
							<span class="key" style={at >= 0 ? `--series: var(--viz-cat-${colorOf(at)})` : ''} aria-hidden="true"></span>
							<span class="about">
								<span class="title">{r.name}</span>
								<span class="what">Order <a href={accountHref(accountId, `orders/${r.order}`)}>{shortId(r.order)}</a>{r.ended_at ? `, ${formatDate(r.ended_at)} ${formatClock(r.ended_at)}` : ''} · {bestOf(r)}{r.cut ? ' · its first lines only' : ''}</span>
							</span>
						</label>
					</li>
				{/each}
			</ul>
		{/if}
		{#if res.data.incomplete}<p class="muted note">Only your own images' newest runs are listed, or they could not all be read; your agent reads any run with get-training-runs.</p>{/if}
	</ContentCard>

	{#if chosen.length > 0}
		<ContentCard title={chosen.length > 1 ? 'Side by side' : 'One run'} subtitle={chosen.length > 1 ? 'Each run is named by what it set otherwise than the others. Hover a chart to read every run at one step.' : 'Pick another run to lay it over this one.'}>
			<ul class="legend">
				{#each chosen as r, i (r.order)}
					<li style={`--series: var(--viz-cat-${colorOf(i)})`}><span class="key" aria-hidden="true"></span><span class="label">{labels.get(r.order)}</span><span class="what">{bestOf(r)}</span></li>
				{/each}
			</ul>
			<div class="charts">
				{@render grid(charts.filter((c) => !c.aside))}
				{#if charts.some((c) => c.aside)}
					<details>
						<summary>Settings and other readings</summary>
						{@render grid(charts.filter((c) => c.aside))}
					</details>
				{/if}
			</div>
		</ContentCard>
	{/if}
{/if}

<style>
	.note {
		margin: 8px 0 0;
		font-size: 0.8rem;
	}

	.template {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
		padding: 12px 12px 0;
		font-size: 0.85rem;
		color: var(--color-text-med);
	}

	.template select {
		font: inherit;
		font-size: 16px;
		padding: 6px 10px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
		cursor: pointer;
	}

	.template select:hover {
		border-color: var(--color-success);
	}

	.runs {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
		margin: 0;
		padding: 12px;
		list-style: none;
	}

	.run {
		display: flex;
		gap: 10px;
		align-items: center;
		height: 100%;
		box-sizing: border-box;
		padding: 10px 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
		cursor: pointer;
	}

	.run:hover {
		border-color: var(--color-success);
	}

	.run.picked {
		border-color: var(--color-success);
		background: var(--color-surface-tint);
	}

	.run.full {
		cursor: default;
		opacity: 0.6;
	}

	.run.full:hover {
		border-color: var(--color-border);
	}

	.run input {
		accent-color: var(--color-success);
		cursor: inherit;
	}

	.key {
		flex-shrink: 0;
		width: 12px;
		height: 3px;
		border-radius: 2px;
		background: var(--series, transparent);
	}

	.about {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	.title,
	.label {
		color: var(--color-text-hi);
		font-size: 0.9rem;
		overflow-wrap: anywhere;
	}

	.what {
		margin: 0;
		font-size: 0.8rem;
		line-height: 1.4;
		color: var(--color-text-lo);
	}

	.what a:hover {
		color: var(--color-text-hi);
	}

	.legend {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 6px 18px;
		margin: 0;
		padding: 12px 12px 0;
		list-style: none;
	}

	.legend li {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 8px;
		align-items: center;
	}

	.charts {
		padding: 12px;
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

	@media (min-width: 900px) {
		.runs,
		.legend {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
