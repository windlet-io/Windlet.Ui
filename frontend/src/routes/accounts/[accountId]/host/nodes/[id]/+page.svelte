<script lang="ts">
	import { onMount } from 'svelte';
	import type { NodeDetail } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import DeviceTable from '#lib/components/DeviceTable.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import WorkloadTable from '#lib/components/WorkloadTable.svelte';
	import { formatDate, formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { factsSince, foldNodeWorkloads, layNodeStates } from '#lib/liveFold.js';
	import { layNodeReadings } from '#lib/nodeReadings.js';
	import { deviceSizes, nodeBadge, shortBuild } from '#lib/nodes.js';
	import { endedNewestFirst, isLive } from '#lib/phases.js';
	import { live as liveFacts } from '#lib/state/live.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';

	const res = new OwnResource<NodeDetail>();
	res.rereadOnRunEdges();
	res.rereadOnNodeChanges();

	onMount(() => {
		void res.load();
	});

	const node = $derived(res.data ? (layNodeReadings(layNodeStates([res.data.node], liveFacts.nodes), liveFacts.nodeReadings, res.askedTold)[0] ?? res.data.node) : null);
	const workloads = $derived(res.data ? foldNodeWorkloads(res.data.workloads, factsSince(liveFacts.facts, res.readAt), res.data.node.name) : []);
	const live = $derived(workloads.filter(isLive));
	const ended = $derived(endedNewestFirst(workloads));
	const workloadPaging = new Paging('node-workloads');
	const workloadsShown = $derived(workloadPaging.of([...live, ...ended]));
	const gpus = $derived((node?.devices ?? []).filter((d) => d.compute.some((c) => c.api !== 'cpu')));
	const free = $derived(gpus.filter((d) => d.availability?.state !== 'busy').length);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} />

{#if res.data && node}
	{@const n = node}
	{@const badge = nodeBadge(n)}
	<div class="page">
		{#if badge.held && n.held}
			<div class="notice danger" role="alert">
				<strong>No order is placed on this node.</strong>
				<p>{n.held}</p>
			</div>
		{:else if badge.draining}
			<div class="notice warning" role="status">
				<strong>Upgrading itself.</strong>
				<p>No new order is placed on this node while it drains; the ones it runs end first, then it restarts on the newer build and takes orders again.</p>
			</div>
		{/if}
		<div class="stat-grid">
			<StatTile label="State" value={badge.label} sub={`${badge.closed ? 'closed to orders, ' : ''}${n.observed_at ? `seen ${formatTime(n.observed_at)}` : 'not heard yet'}`} live={badge.live} />
			<StatTile label="Registered" value={formatDate(n.registered_at)} sub={n.driver ? `driver ${n.driver}` : 'no driver reported'} />
			{#if badge.noOrders}
				<StatTile label="GPUs free" value="—" sub={badge.noOrders} />
			{:else}
				<StatTile label="GPUs free" value={`${free} / ${gpus.length}`} sub="not held by the owner" />
			{/if}
			<StatTile label="Workloads live" value={String(live.length)} sub="on this node now" live={live.length > 0} />
			<StatTile label="Build" value={shortBuild(n.build) ?? '—'} sub={n.contract == null ? 'not reported' : `contract ${n.contract}${badge.held ? ', older than the platform serves' : ''}`} />
		</div>
		{#if n.failed_build}
			<p class="failed">The build <span class="mono">{shortBuild(n.failed_build)}</span> did not come up on this host, so its installer put the node's build back; that build is never installed here again.</p>
		{/if}

		<ContentCard title="Devices" subtitle={`${n.devices.length} on ${n.name}`}>
			<DeviceTable devices={n.devices} />
		</ContentCard>

		{#if deviceSizes(n).length > 0}
			{@const sizes = deviceSizes(n)}
			<ContentCard title="Sizes" subtitle="What each device sells as, and what the next size needs">
				<ul class="sizes">
					{#each sizes as s (s.device)}
						<li>
							<span class="mono">{s.device}</span> · {s.name}:
							{#if s.sellsAs}sells as <strong>{s.sellsAs}</strong>{:else}sells no size{/if}{#if s.next}{#if s.stops.length > 0}; not {s.next}, which needs {s.stops.join('; ')}{/if}{:else}, the largest on the menu{/if}
						</li>
					{/each}
				</ul>
			</ContentCard>
		{/if}

		<ContentCard title="Workloads on this node" subtitle="Live first, as the platform places them">
			{#if live.length === 0 && ended.length === 0}
				<EmptyState title="Nothing has run here" description="A workload placed on this node shows up here, from queued to ended." />
			{:else}
				<WorkloadTable workloads={workloadsShown.items} />
				<Pager shown={workloadsShown} paging={workloadPaging} label="Pages of workloads" />
			{/if}
		</ContentCard>
	</div>
{/if}

<style>
	.notice {
		border: 1px solid;
		border-radius: var(--radius-card, 10px);
		padding: 12px 14px;
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}

	.notice p {
		margin: 4px 0 0;
		color: var(--color-text-hi);
	}

	.notice.danger {
		background: var(--color-danger-bg);
		border-color: var(--color-danger);
		color: var(--color-danger);
	}

	.notice.warning {
		background: var(--color-warning-bg);
		border-color: var(--color-warning);
		color: var(--color-warning);
	}

	.failed {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	.sizes {
		margin: 0;
		padding-left: 18px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}
</style>
