<script lang="ts">
	import { onMount } from 'svelte';
	import type { AccountOrders, Order } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import OrderTable from '#lib/components/OrderTable.svelte';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { isLive, upsertBy } from '#lib/phases.js';
	import { windletHub } from '#lib/windletHub.js';

	const res = new OwnResource<AccountOrders>();

	onMount(() => {
		void res.load();
		return windletHub.on('WorkloadPhaseChanged', (m) => {
			if (!res.data || m.workload.holder !== null) return;
			const { node: _n, device: _d, holder: _h, ...order } = m.workload;
			res.data = { orders: upsertBy<Order>(res.data.orders, order, (o) => o.order) };
		});
	});

	const live = $derived((res.data?.orders ?? []).filter(isLive));
	const ended = $derived((res.data?.orders ?? []).filter((o) => !isLive(o)).sort((a, b) => (b.ended_at ?? '').localeCompare(a.ended_at ?? '')));
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to follow the orders your agent placed." />

{#if res.data}
	<div class="page">
		<ContentCard title="Live orders" subtitle="Queued, pulling and running, as the platform tells it" badge={String(live.length)}>
			{#if live.length === 0}
				<EmptyState title="No order running" description="Your agent orders by size; the order shows here from the moment it is queued." />
			{:else}
				<OrderTable orders={live} showStop />
			{/if}
		</ContentCard>
		<ContentCard title="Ended" subtitle="Finished, failed, stopped or lost, newest first" badge={String(ended.length)}>
			{#if ended.length === 0}
				<EmptyState title="Nothing has ended yet" />
			{:else}
				<OrderTable orders={ended} />
			{/if}
		</ContentCard>
	</div>
{/if}
