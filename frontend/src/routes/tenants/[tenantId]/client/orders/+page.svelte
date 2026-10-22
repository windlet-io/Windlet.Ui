<script lang="ts">
	import { onMount } from 'svelte';
	import type { ClientOrders, Order } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MockAction from '#lib/components/MockAction.svelte';
	import PhaseChip from '#lib/components/PhaseChip.svelte';
	import { formatDuration, formatMoney, formatPrice, formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { costSoFar, liveSeconds } from '#lib/numbers.js';
	import { isLive, upsertBy } from '#lib/phases.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { windletHub } from '#lib/windletHub.js';

	const res = new OwnResource<ClientOrders>();

	onMount(() => {
		void res.load();
		return windletHub.on('WorkloadPhaseChanged', (m) => {
			if (!res.data || m.role !== 'client') return;
			res.data = { orders: upsertBy<Order>(res.data.orders, m.workload, (o) => o.order) };
		});
	});

	const live = $derived((res.data?.orders ?? []).filter(isLive));
	const ended = $derived((res.data?.orders ?? []).filter((o) => !isLive(o)));
</script>

{#snippet table(orders: Order[], showStop: boolean)}
	<div class="table-scroll">
		<table class="data-table">
			<thead>
				<tr>
					<th>Order</th>
					<th>Size</th>
					<th>Phase</th>
					<th>Queued</th>
					<th>Started</th>
					<th class="right">Running time</th>
					<th>Receipt</th>
					<th class="right">Cost</th>
					{#if showStop}<th></th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each orders as o (o.order)}
					<tr>
						<td data-label="Order" class="mono">{o.order}{#if o.attempt > 1} <span class="chip warning">attempt {o.attempt}</span>{/if}</td>
						<td data-label="Size" class="mono">{o.size ?? '—'}</td>
						<td data-label="Phase"><PhaseChip phase={o.phase} outcome={o.outcome} /></td>
						<td data-label="Queued" class="num">{formatTime(o.queued_at)}</td>
						<td data-label="Started" class="num">{formatTime(o.started_at)}</td>
						<td data-label="Running time" class="num right">{o.started_at ? formatDuration(liveSeconds(o.started_at, o.ended_at, clock.now)) : '—'}</td>
						<td data-label="Receipt" class="num">
							{#if o.receipt}<span class="mono">{o.receipt.size}</span> at {formatPrice(o.receipt.price_per_second, o.receipt.currency)}/s{:else}<span class="muted">when placed</span>{/if}
						</td>
						<td data-label="Cost" class="num right">{o.receipt ? formatMoney(costSoFar(o.receipt, o.started_at, o.ended_at, clock.now), o.receipt.currency) : '—'}</td>
						{#if showStop}<td data-label="" class="action"><MockAction label="Stop" command={`stop-job naming ${o.order}`} /></td>{/if}
					</tr>
					{#if o.reason && o.outcome !== 'finished'}
						<tr><td class="wide muted reason" data-label="Why" colspan="9">{o.reason}</td></tr>
					{/if}
				{/each}
			</tbody>
		</table>
	</div>
{/snippet}

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to follow the orders your agent placed." />

{#if res.data}
	<div class="page">
		<ContentCard title="Live orders" subtitle="Queued, pulling and running, as the cloud tells it" badge={String(live.length)}>
			{#if live.length === 0}
				<EmptyState title="No order running" description="Your agent orders by size with run-job; the order shows here from the moment it is queued." />
			{:else}
				{@render table(live, true)}
			{/if}
		</ContentCard>
		<ContentCard title="Ended" subtitle="Finished, failed or stopped" badge={String(ended.length)}>
			{#if ended.length === 0}
				<EmptyState title="Nothing has ended yet" />
			{:else}
				{@render table(ended, false)}
			{/if}
		</ContentCard>
	</div>
{/if}

<style>
	.reason {
		white-space: normal;
		font-size: 0.78rem;
	}

	.action :global(.mock-action) {
		padding: 5px 10px;
		font-size: 0.78rem;
	}
</style>
