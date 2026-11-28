<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountOverview, Node } from '#lib/apiTypes.js';
	import LoadState from '#lib/components/LoadState.svelte';
	import MachinesCard from '#lib/components/MachinesCard.svelte';
	import OrdersCard from '#lib/components/OrdersCard.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import { OwnResource } from '#lib/loader.svelte.js';
	import type { OrderPick } from '#lib/catalogue.js';
	import { factsSince, foldOrders, layNodeStates, QUEUED_OR_PLACED } from '#lib/liveFold.js';
	import { layNodeReadings } from '#lib/nodeReadings.js';
	import { endedNewestFirst, isLive } from '#lib/phases.js';
	import { live } from '#lib/state/live.svelte.js';
	import { session } from '#lib/state/session.svelte.js';
	import { cardsFree, runningSub } from '#lib/orderRows.js';
	import { accountHref } from '#lib/navItems.js';
	import { machinesWithCards, nodesShown } from '#lib/nodes.js';

	const res = new OwnResource<AccountOverview>();
	const accountId = $derived(page.params.accountId ?? '');
	let picked = $state<OrderPick | null>(null);

	onMount(() => {
		void res.load();
		return () => res.dispose();
	});

	res.rereadOnRunEdges();
	res.rereadOnFacts(QUEUED_OR_PLACED);
	res.rereadOnNodeChanges();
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
	const menu = $derived(live.menu ?? res.data?.menu ?? null);
	const free = $derived(cardsFree(menu));
	let heldNodes: Node[] = [];
	const readNodes = $derived.by(() => (heldNodes = nodesShown(heldNodes, res.data)));
	const nodes = $derived(layNodeReadings(layNodeStates(readNodes, live.nodes), live.nodeReadings, res.askedTold));
	const machines = $derived(view ? machinesWithCards(nodes, view.live, menu?.own_models ?? null) : []);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see your orders and workloads." />

{#if res.data && view}
	<div class="page">
		<div class="stat-grid">
			{#if free}
				<StatTile label="Cards free" value={`${free.free} / ${free.total}`} sub="on the machines here, to take an order now" live={free.free > 0} />
			{:else}
				<StatTile label="Orders live" value={String(view.live.length)} sub="queued, pulling or running" live={view.live.length > 0} />
			{/if}
			<StatTile label="Running now" value={String(view.running)} sub={runningSub(view.live.length, view.running)} live={view.running > 0} />
		</div>

		<MachinesCard
			{machines}
			{menu}
			unavailable={res.data.menuUnavailable}
			nodesUnavailable={res.data.nodesUnavailable ?? false}
			nodeHref={(node) => accountHref(accountId, `host/nodes/${node}`)}
			orderHref={(order) => accountHref(accountId, `orders/${order}`)}
			bringOnHref={accountHref(accountId, 'host/keys')}
			allHref={accountHref(accountId, 'host')}
			trainHref={accountHref(accountId, 'playground')}
			modelsHref={`${accountHref(accountId, 'playground')}#models`}
			onpick={(pick) => (picked = pick)}
		/>

		<OrdersCard
			{accountId}
			live={view.live}
			ended={view.ended}
			{menu}
			templates={res.data.templates}
			members={res.data.members ?? []}
			me={session.user?.accountId ?? null}
			{picked}
			onpick={(pick) => (picked = pick)}
			onplaced={() => void res.refresh()}
		/>
	</div>
{/if}
