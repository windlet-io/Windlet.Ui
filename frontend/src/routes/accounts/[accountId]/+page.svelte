<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountOverview } from '#lib/apiTypes.js';
	import LoadState from '#lib/components/LoadState.svelte';
	import MenuCard from '#lib/components/MenuCard.svelte';
	import OrdersCard from '#lib/components/OrdersCard.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import { formatDate, formatMoney } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { factsSince, foldOrders } from '#lib/liveFold.js';
	import { liveUsage, sumByCurrency } from '#lib/numbers.js';
	import { endedNewestFirst, isLive } from '#lib/phases.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { live } from '#lib/state/live.svelte.js';

	const res = new OwnResource<AccountOverview>();
	const accountId = $derived(page.params.accountId ?? '');
	let picked = $state<string | null>(null);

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
			spent: sumByCurrency(d.usage.jobs.map((j) => liveUsage(j, clock.now)))
		};
	});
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

		<OrdersCard
			{accountId}
			live={view.live}
			ended={view.ended}
			menu={live.menu ?? res.data.menu}
			templates={res.data.templates}
			{picked}
			onpick={(size) => (picked = size)}
			onplaced={() => void res.refresh()}
		/>

		<MenuCard
			menu={live.menu ?? res.data.menu}
			subtitle="Each size shows its device memory and its price per hour. You pay per second while a workload runs. Now: it can start at once. Queue: it waits for room, and says why when a booking is not the whole of it. Not offered: no device can take this size at the moment."
			floors={false}
			unavailable={res.data.menuUnavailable}
			unavailableText="Your orders are current; the menu shows again on the next reading."
			emptyTitle="Nothing is on the menu yet"
			onpick={(size) => (picked = size)}
		/>
	</div>
{/if}
