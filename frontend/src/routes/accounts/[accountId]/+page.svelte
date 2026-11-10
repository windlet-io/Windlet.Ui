<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountOverview } from '#lib/apiTypes.js';
	import LoadState from '#lib/components/LoadState.svelte';
	import MenuCard from '#lib/components/MenuCard.svelte';
	import OrdersCard from '#lib/components/OrdersCard.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import { OwnResource } from '#lib/loader.svelte.js';
	import type { OrderPick } from '#lib/catalogue.js';
	import { factsSince, foldOrders } from '#lib/liveFold.js';
	import { endedNewestFirst, isLive } from '#lib/phases.js';
	import { live } from '#lib/state/live.svelte.js';

	const QUEUED: ReadonlySet<string> = new Set(['JobQueued']);
	const res = new OwnResource<AccountOverview>();
	const accountId = $derived(page.params.accountId ?? '');
	let picked = $state<OrderPick | null>(null);

	onMount(() => {
		void res.load();
		return () => res.dispose();
	});

	res.rereadOnRunEdges();
	res.rereadOnFacts(QUEUED);
	res.rereadOnMenusWhile(() => view?.live.some((o) => o.phase === 'queued') ?? false);

	const view = $derived.by(() => {
		const d = res.data;
		if (!d) return null;
		const all = foldOrders(d.orders, factsSince(live.facts, res.readAt));
		const orders = all.filter(isLive);
		return {
			live: orders,
			ended: endedNewestFirst(all),
			running: orders.filter((o) => o.phase === 'running').length
		};
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see your orders and workloads." />

{#if res.data && view}
	<div class="page">
		<div class="stat-grid">
			<StatTile label="Orders live" value={String(view.live.length)} sub="queued, pulling or running" live={view.live.length > 0} />
			<StatTile label="Running" value={String(view.running)} sub="workloads running now" />
		</div>

		<OrdersCard
			{accountId}
			live={view.live}
			ended={view.ended}
			menu={live.menu ?? res.data.menu}
			templates={res.data.templates}
			{picked}
			onpick={(pick) => (picked = pick)}
			onplaced={() => void res.refresh()}
		/>

		<MenuCard
			menu={live.menu ?? res.data.menu}
			floors={false}
			unavailable={res.data.menuUnavailable}
			unavailableText="Your orders are current; the menu shows again on the next reading."
			emptyTitle="Nothing is on the menu yet"
			emptyText="Bring a machine of yours on under Nodes: its cards show here, and an order of one runs on it at no price."
			onpick={(pick) => (picked = pick)}
		/>
	</div>
{/if}
