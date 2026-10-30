<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountOverview } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MenuBins from '#lib/components/MenuBins.svelte';
	import MenuTable from '#lib/components/MenuTable.svelte';
	import MenuViewToggle from '#lib/components/MenuViewToggle.svelte';
	import OrderTable from '#lib/components/OrderTable.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import ViewToggle from '#lib/components/ViewToggle.svelte';
	import { formatDate, formatMoney } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { factsSince, foldOrders } from '#lib/liveFold.js';
	import { binsOf, orderableMenu } from '#lib/menu.js';
	import { liveUsage, sumByCurrency } from '#lib/numbers.js';
	import { endedNewestFirst, isLive } from '#lib/phases.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { live } from '#lib/state/live.svelte.js';
	import { menuView } from '#lib/state/menuView.svelte.js';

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
		return {
			live: orders,
			ended: endedNewestFirst(all),
			running: orders.filter((o) => o.phase === 'running').length,
			spent: sumByCurrency(d.usage.jobs.map((j) => liveUsage(j, clock.now))),
			menu: orderableMenu(live.menu ?? d.menu)
		};
	});

	const bins = $derived(view?.menu ? binsOf(view.menu.menu) !== null : false);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see your orders, workloads and bill." />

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
		</div>

		<ContentCard title="Orders" info collapsible subtitle={tab === 'live' ? 'Queued, pulling and running, as the platform tells it' : 'Finished, failed, stopped or lost, newest first'} actions={ordersToggle}>
			{#if tab === 'live'}
				<div id="panel-live" class="panel">
					{#if view.live.length === 0}
						<EmptyState title="No order running" description="Your agent orders by size; the order shows here from the moment it is queued." />
					{:else}
						<OrderTable orders={view.live} showStop hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} />
					{/if}
				</div>
			{:else}
				<div id="panel-ended" class="panel">
					{#if view.ended.length === 0}
						<EmptyState title="Nothing has ended yet" />
					{:else}
						<OrderTable orders={view.ended} hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} />
					{/if}
				</div>
			{/if}
		</ContentCard>

		<ContentCard title="Menu" info collapsible subtitle="Every size by the second: Now runs at once, Queue waits for a device, Not offered has no device that holds it" badge={view.menu ? `${view.menu.now} now` : undefined} actions={bins ? toggle : undefined}>
			{#if view.menu && bins && menuView.current === 'bins'}
				<MenuBins menu={view.menu.menu} />
			{:else if view.menu}
				<MenuTable menu={view.menu.menu} floors={false} />
			{:else if res.data.menuUnavailable}
				<EmptyState title="The menu could not be read" description="Your orders are current; the menu shows again on the next reading." />
			{:else}
				<EmptyState title="Nothing is on the menu yet" />
			{/if}
		</ContentCard>
	</div>
{/if}

{#snippet toggle()}
	<MenuViewToggle />
{/snippet}

{#snippet ordersToggle()}
	{#if view}
		<ViewToggle
			views={[
				{ id: 'live', label: 'Live', count: view.live.length, pending: view.live.length > 0 },
				{ id: 'ended', label: 'Ended', count: view.ended.length }
			]}
			bind:active={tab}
			label="Show the orders"
			hash
			remember="orders-view"
		/>
	{/if}
{/snippet}

<style>
	.panel {
		margin-top: 12px;
	}
</style>
