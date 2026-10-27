<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountOverview } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MenuTable from '#lib/components/MenuTable.svelte';
	import NodeCard from '#lib/components/NodeCard.svelte';
	import OrderTable from '#lib/components/OrderTable.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import { formatDate, formatMoney } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { factsSince, foldOrders, layNodeStates } from '#lib/liveFold.js';
	import { liveUsage, sumByCurrency } from '#lib/numbers.js';
	import { endedNewestFirst, isLive } from '#lib/phases.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { live } from '#lib/state/live.svelte.js';

	const res = new OwnResource<AccountOverview>();
	const accountId = $derived(page.params.accountId ?? '');
	let tab = $state('live');

	onMount(() => {
		void res.load();
		return () => res.dispose();
	});

	res.rereadOnRunEdges();

	const view = $derived.by(() => {
		const d = res.data;
		if (!d) return null;
		const all = foldOrders(d.orders, factsSince(live.facts, res.readAt));
		const orders = all.filter(isLive);
		const nodes = layNodeStates(d.nodes, live.nodes);
		return {
			live: orders,
			ended: endedNewestFirst(all),
			nodes,
			running: orders.filter((o) => o.phase === 'running').length,
			spent: sumByCurrency(d.usage.jobs.map((j) => liveUsage(j, clock.now))),
			up: nodes.filter((n) => n.state === 'up').length,
			menu: d.menu?.currency && d.menu.sizes.length > 0 ? { ...d.menu, currency: d.menu.currency } : null,
			orderableNow: d.menu?.sizes.filter((s) => s.available_now).length ?? 0
		};
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see your orders, workloads, bill and nodes." />

{#if res.data && view}
	<div class="page">
		<div class="stat-grid">
			<StatTile label="Orders live" value={String(view.live.length)} sub="queued, pulling or running" live={view.live.length > 0} />
			<StatTile label="Running" value={String(view.running)} sub="workloads billing now" />
			<StatTile
				label="Spent"
				value={view.spent.length ? view.spent.map((t) => formatMoney(t.cost, t.currency)).join(' · ') : '—'}
				sub={res.data.usage.from ? `since ${formatDate(res.data.usage.from)}` : 'this period'}
				href={accountHref(accountId, 'bill')}
			/>
			<StatTile label="Nodes up" value={`${view.up} / ${view.nodes.length}`} sub="registered with Windlet" live={view.up > 0} href={accountHref(accountId, 'nodes')} />
		</div>

		<ContentCard title="Orders" subtitle={tab === 'live' ? 'Queued, pulling and running, as the platform tells it' : 'Finished, failed, stopped or lost, newest first'}>
			<Tabs
				tabs={[
					{ id: 'live', label: 'Live', count: view.live.length, pending: view.live.length > 0 },
					{ id: 'ended', label: 'Ended', count: view.ended.length }
				]}
				bind:active={tab}
				label="Orders"
			/>
			{#if tab === 'live'}
				<div id="panel-live" role="tabpanel" aria-labelledby="tab-live" class="panel">
					{#if view.live.length === 0}
						<EmptyState title="No order running" description="Your agent orders by size; the order shows here from the moment it is queued." />
					{:else}
						<OrderTable orders={view.live} showStop hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} />
					{/if}
				</div>
			{:else}
				<div id="panel-ended" role="tabpanel" aria-labelledby="tab-ended" class="panel">
					{#if view.ended.length === 0}
						<EmptyState title="Nothing has ended yet" />
					{:else}
						<OrderTable orders={view.ended} hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} />
					{/if}
				</div>
			{/if}
		</ContentCard>

		<ContentCard title="Menu" subtitle="The sizes you can order, by the second; Now runs at once, Queue waits for a device" badge={view.menu ? `${view.orderableNow} now` : undefined}>
			{#if view.menu}
				<MenuTable menu={view.menu} floors={false} />
			{:else if res.data.menuUnavailable}
				<EmptyState title="The menu could not be read" description="Your orders and nodes are current; the menu shows again on the next reading." />
			{:else}
				<EmptyState title="Nothing is on the menu yet" />
			{/if}
		</ContentCard>

		{#if view.nodes.length > 0}
			<section>
				<h2 class="section-title">Nodes</h2>
				<div class="nodes">
					{#each view.nodes as n (n.name)}
						<NodeCard node={n} href={accountHref(accountId, `nodes/${n.name}`)} />
					{/each}
				</div>
			</section>
		{/if}
	</div>
{/if}

<style>
	.panel {
		margin-top: 12px;
	}

	.nodes {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
		gap: 12px;
	}
</style>
