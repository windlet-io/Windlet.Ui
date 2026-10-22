<script lang="ts">
	import { onMount } from 'svelte';
	import type { Usage } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MockAction from '#lib/components/MockAction.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import UsageTable from '#lib/components/host/UsageTable.svelte';
	import { formatDate, formatHours, formatMoney, formatPercent } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { liveUsage, sumByCurrency, upsertUsageJob } from '#lib/numbers.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { windletHub } from '#lib/windletHub.js';

	const res = new OwnResource<Usage>();
	let loadedCost = $state<Record<string, number>>({});

	onMount(() => {
		void res.load(undefined, (data) => {
			loadedCost = Object.fromEntries(sumByCurrency(data.jobs).map((t) => [t.currency, t.cost]));
		});
		return windletHub.on('UsageUpdated', (m) => {
			if (!res.data || m.role !== 'client') return;
			const jobs = upsertUsageJob(res.data.jobs, m.job);
			res.data = { ...res.data, jobs, totals: sumByCurrency(jobs) };
		});
	});

	const view = $derived.by(() => {
		const d = res.data;
		if (!d) return null;
		const jobs = d.jobs.map((j) => liveUsage(j, clock.now));
		const totals = sumByCurrency(jobs);
		const since = (currency: string) => (totals.find((t) => t.currency === currency)?.cost ?? 0) - (loadedCost[currency] ?? 0);
		const cap = d.cap ? { ...d.cap, spent: d.cap.spent + Math.max(0, since(d.cap.currency)) } : null;
		return { jobs: [...jobs].sort((a, b) => b.started.localeCompare(a.started)), totals, cap };
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see what your orders cost." />

{#if res.data && view}
	<div class="page">
		<p class="window muted">{res.data.from ? `From ${formatDate(res.data.from)} to now` : 'Every job so far'} · what get-usage answers, by the second</p>

		{#if view.totals.length === 0}
			<div class="panel"><EmptyState title="Nothing spent yet" /></div>
		{:else}
			<div class="stat-grid">
				{#each view.totals as t (t.currency)}
					<StatTile label={`Spent · ${t.currency}`} value={formatMoney(t.cost, t.currency)} sub={`${formatHours(t.seconds)} billed`} />
				{/each}
			</div>
		{/if}

		<ContentCard title="Spending cap" subtitle="What all your orders by size may cost together">
			{#snippet actions()}
				<MockAction label="Change" command="set-spending-cap" />
			{/snippet}
			{#if view.cap}
				{@const used = view.cap.amount > 0 ? Math.min(1, (view.cap.spent + view.cap.held) / view.cap.amount) : 0}
				<div class="cap">
					<div class="cap-figures">
						<span><span class="muted">Cap</span> <strong class="num">{formatMoney(view.cap.amount, view.cap.currency)}</strong></span>
						<span><span class="muted">Spent</span> <span class="num">{formatMoney(view.cap.spent, view.cap.currency)}</span></span>
						<span><span class="muted">Held by open orders</span> <span class="num">{formatMoney(view.cap.held, view.cap.currency)}</span></span>
						<span><span class="muted">Left</span> <span class="num">{formatMoney(Math.max(0, view.cap.amount - view.cap.spent - view.cap.held), view.cap.currency)}</span></span>
					</div>
					<div class="bar" role="meter" aria-label="Share of the cap used" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(used * 100)}>
						<span class="fill" class:near={used > 0.8} style:width={`${used * 100}%`}></span>
					</div>
					<p class="muted small">{formatPercent(used)} of the cap used or held. Under a cap your agent sends deadline_seconds with each order.</p>
				</div>
			{:else}
				<p class="muted small">No cap: orders by size are not bounded. Your agent sets one with set-spending-cap.</p>
			{/if}
		</ContentCard>

		<ContentCard title="Usage per job" subtitle="Billed from JobStarted to its end at the receipt's price">
			{#if view.jobs.length === 0}
				<EmptyState title="No jobs in this window" />
			{:else}
				<UsageTable jobs={view.jobs} />
			{/if}
		</ContentCard>
	</div>
{/if}

<style>
	.window {
		margin: 0;
		font-size: 0.8rem;
	}

	.cap {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.cap-figures {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px 16px;
		font-size: 0.85rem;
	}

	.bar {
		height: 8px;
		border-radius: 999px;
		background: var(--color-surface-subtle);
		overflow: hidden;
	}

	.fill {
		display: block;
		height: 100%;
		background: var(--color-accent);
	}

	.fill.near {
		background: var(--color-warning);
	}

	.small {
		margin: 0;
		font-size: 0.78rem;
	}

	@media (min-width: 769px) {
		.cap-figures {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
</style>
