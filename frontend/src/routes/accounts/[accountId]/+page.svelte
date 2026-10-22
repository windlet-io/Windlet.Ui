<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountOverview, Order } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import NodeCard from '#lib/components/NodeCard.svelte';
	import OrderTable from '#lib/components/OrderTable.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import { formatDate, formatMoney } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { applyNodeState } from '#lib/nodes.js';
	import { liveUsage, sumByCurrency } from '#lib/numbers.js';
	import { isLive, upsertBy } from '#lib/phases.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { windletHub } from '#lib/windletHub.js';

	const res = new OwnResource<AccountOverview>();
	const accountId = $derived(page.params.accountId ?? '');

	onMount(() => {
		void res.load();
		const offs = [
			windletHub.on('NodeStateChanged', (m) => {
				if (res.data) res.data = { ...res.data, nodes: applyNodeState(res.data.nodes, m.node) };
			}),
			windletHub.on('WorkloadPhaseChanged', (m) => {
				if (!res.data || m.workload.holder !== null) return;
				const { node: _n, device: _d, holder: _h, ...order } = m.workload;
				res.data = { ...res.data, orders: upsertBy<Order>(res.data.orders, order, (o) => o.order) };
			})
		];
		return () => offs.forEach((off) => off());
	});

	const view = $derived.by(() => {
		const d = res.data;
		if (!d) return null;
		const live = d.orders.filter(isLive);
		return {
			live,
			running: live.filter((o) => o.phase === 'running').length,
			spent: sumByCurrency(d.usage.jobs.map((j) => liveUsage(j, clock.now))),
			up: d.nodes.filter((n) => n.state === 'up').length
		};
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see your orders, workloads, bill and nodes." />

{#if res.data && view}
	<div class="page">
		<div class="stat-grid">
			<StatTile label="Orders live" value={String(view.live.length)} sub="queued, pulling or running" live={view.live.length > 0} href={accountHref(accountId, 'orders')} />
			<StatTile label="Running" value={String(view.running)} sub="workloads billing now" href={accountHref(accountId, 'workloads')} />
			<StatTile
				label="Spent"
				value={view.spent.length ? view.spent.map((t) => formatMoney(t.cost, t.currency)).join(' · ') : '—'}
				sub={res.data.usage.from ? `since ${formatDate(res.data.usage.from)}` : 'this period'}
				href={accountHref(accountId, 'bill')}
			/>
			<StatTile label="Nodes up" value={`${view.up} / ${res.data.nodes.length}`} sub="registered with Windlet" live={view.up > 0} href={accountHref(accountId, 'nodes')} />
		</div>

		<ContentCard title="Live orders" subtitle="Queued, pulling and running, as the platform tells it" badge={String(view.live.length)}>
			{#if view.live.length === 0}
				<EmptyState title="No order running" description="Your agent orders by size; the order shows here from the moment it is queued." />
			{:else}
				<OrderTable orders={view.live} showStop />
			{/if}
		</ContentCard>

		{#if res.data.nodes.length > 0}
			<section>
				<h2 class="section-title">Nodes</h2>
				<div class="nodes">
					{#each res.data.nodes as n (n.name)}
						<NodeCard node={n} href={accountHref(accountId, `nodes/${n.name}`)} />
					{/each}
				</div>
			</section>
		{/if}
	</div>
{/if}

<style>
	.nodes {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
		gap: 12px;
	}
</style>
