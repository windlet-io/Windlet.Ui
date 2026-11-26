<script lang="ts">
	import { onMount } from 'svelte';
	import type { Usage } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MockAction from '#lib/components/MockAction.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import UsageTable from '#lib/components/UsageTable.svelte';
	import { formatDate, formatHours, formatMoney, formatPercent } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { QUEUED_OR_PLACED } from '#lib/liveFold.js';
	import { liveCap, liveUsage, sumByCurrency } from '#lib/numbers.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { live } from '#lib/state/live.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';

	const res = new OwnResource<Usage>();
	const usagePaging = new Paging('usage');

	onMount(() => {
		void res.load();
		return () => res.dispose();
	});

	res.rereadOnRunEdges();
	res.rereadOnFacts(QUEUED_OR_PLACED);

	const view = $derived.by(() => {
		const d = res.data;
		if (!d) return null;
		const jobs = d.jobs.map((j) => liveUsage(j, clock.now));
		return { jobs: [...jobs].sort((a, b) => b.started.localeCompare(a.started)), totals: sumByCurrency(jobs), cap: d.cap ? liveCap(d.cap, d.jobs, clock.now) : null };
	});
	const usageShown = $derived(usagePaging.of(view?.jobs ?? []));
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see your bill." />

{#if res.data && view}
	<div class="page">
		<p class="window muted">{res.data.from ? `From ${formatDate(res.data.from)} to now` : 'Every order so far'} · usage by the second, at each order's price</p>

		{#if view.totals.length === 0}
			<div class="panel"><EmptyState title="Nothing billed yet" description="An order is billed from the second its workload starts to the second it ends." /></div>
		{:else}
			<div class="stat-grid">
				{#each view.totals as t (t.currency)}
					<StatTile label={`Spent · ${t.currency}`} value={formatMoney(t.cost, t.currency)} sub={`${formatHours(t.seconds)} billed`} />
				{/each}
			</div>
		{/if}

		<ContentCard title="Spending cap" subtitle="What all your orders may cost together" info>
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
				<p class="muted small">No cap: your orders are not bounded. Your agent sets one with set-spending-cap.</p>
			{/if}
		</ContentCard>

		<ContentCard title="Usage per order" subtitle="Seconds from JobStarted to its end, at its receipt's price" info>
			{#if view.jobs.length === 0}
				<EmptyState title="No orders in this period" />
			{:else}
				<UsageTable jobs={usageShown.items} />
				<Pager shown={usageShown} paging={usagePaging} label="Pages of usage" />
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
