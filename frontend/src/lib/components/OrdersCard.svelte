<script lang="ts">
	import type { Order } from '#lib/apiTypes.js';
	import { accountHref } from '#lib/navItems.js';
	import ContentCard from './ContentCard.svelte';
	import EmptyState from './EmptyState.svelte';
	import OrderTable from './OrderTable.svelte';
	import ViewToggle from './ViewToggle.svelte';

	let { accountId, live, ended }: { accountId: string; live: Order[]; ended: Order[] } = $props();

	let tab = $state('live');
</script>

<ContentCard
	title="Orders"
	info
	collapsible
	subtitle={tab === 'live' ? 'Queued, pulling and running, as the platform tells it' : 'Finished, failed, stopped or lost, newest first'}
	actions={toggle}
>
	<div class="panel">
		{#if tab === 'live'}
			{#if live.length === 0}
				<EmptyState title="No order running" description="Your agent orders by size; the order shows here from the moment it is queued." />
			{:else}
				<OrderTable orders={live} showStop hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} />
			{/if}
		{:else if ended.length === 0}
			<EmptyState title="Nothing has ended yet" />
		{:else}
			<OrderTable orders={ended} hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} />
		{/if}
	</div>
</ContentCard>

{#snippet toggle()}
	<ViewToggle
		views={[
			{ id: 'live', label: 'Live', count: live.length, pending: live.length > 0 },
			{ id: 'ended', label: 'Ended', count: ended.length }
		]}
		bind:active={tab}
		label="Show the orders"
		hash
		remember="orders-view"
	/>
{/snippet}

<style>
	.panel {
		margin-top: 12px;
	}
</style>
