<script lang="ts">
	import { onMount } from 'svelte';
	import type { HostUsage } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import EarningsChart from '#lib/components/host/EarningsChart.svelte';
	import UsageTable from '#lib/components/host/UsageTable.svelte';
	import { formatDate, formatHours, formatMoney, formatNumber, formatPercent } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { dailySeries, liveUsage, netOf, sumByCurrency, upsertUsageJob } from '#lib/numbers.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { windletHub } from '#lib/windletHub.js';

	const res = new OwnResource<HostUsage>();

	onMount(() => {
		void res.load();
		const off = windletHub.on('UsageUpdated', (m) => {
			if (!res.data || m.role !== 'host') return;
			const jobs = upsertUsageJob(res.data.jobs, m.job);
			res.data = { ...res.data, jobs, totals: sumByCurrency(jobs) };
		});
		return off;
	});

	const view = $derived.by(() => {
		const d = res.data;
		if (!d) return null;
		const now = new Date(clock.now).toISOString();
		const jobs = d.jobs.map((j) => liveUsage(j, clock.now));
		const totals = sumByCurrency(jobs);
		const from = d.from ?? jobs.reduce<string | null>((min, j) => (min === null || j.started < min ? j.started : min), null) ?? now;
		const currencies = totals.map((t) => t.currency);
		const charts = currencies.map((currency) => ({ currency, points: dailySeries(jobs, from, now, currency) }));
		return { jobs: [...jobs].sort((a, b) => b.started.localeCompare(a.started)), totals, from, charts };
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see what your machines earned." />

{#if res.data && view}
	<div class="page">
		<p class="window muted">From {formatDate(view.from)} to now · Windlet's fee {formatPercent(res.data.fee_rate)} · payouts are not part of this view yet</p>

		{#if view.totals.length === 0}
			<div class="panel"><EmptyState title="Nothing earned yet" description="When a client's job runs on one of your machines, what it is billed shows here, by the second." /></div>
		{:else}
			{#each view.totals as t (t.currency)}
				<div class="stat-grid totals">
					<StatTile label={`Gross · ${t.currency}`} value={formatMoney(t.cost, t.currency)} sub="what clients were billed" />
					<StatTile label={`Net · ${t.currency}`} value={formatMoney(netOf(t.cost, res.data.fee_rate), t.currency)} sub={`after ${formatPercent(res.data.fee_rate)} fee`} />
					<StatTile label="Hosted" value={formatHours(t.seconds)} sub="billed time" />
					<StatTile label="Jobs" value={String(view.jobs.filter((j) => j.currency === t.currency).length)} sub="by size" />
				</div>
			{/each}

			{#each view.charts as c (c.currency)}
				<ContentCard title={`Over time · ${c.currency}`} subtitle="Per day, UTC">
					<div class="charts">
						<EarningsChart points={c.points} value="cost" label="Gross per day" color="var(--viz-cat-1)" format={(v) => formatMoney(v, c.currency)} />
						<EarningsChart points={c.points} value="hours" label="Hosted hours per day" color="var(--viz-cat-3)" format={(v) => `${formatNumber(v)} h`} />
					</div>
				</ContentCard>
			{/each}

			<ContentCard title="Usage per workload" subtitle="Each job from its start to its end, at its receipt's price">
				<UsageTable jobs={view.jobs} showHolder showMachine />
			</ContentCard>
		{/if}
	</div>
{/if}

<style>
	.window {
		margin: 0;
		font-size: 0.8rem;
	}

	.charts {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
	}

	@media (min-width: 900px) {
		.totals {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}

		.charts {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
	}
</style>
