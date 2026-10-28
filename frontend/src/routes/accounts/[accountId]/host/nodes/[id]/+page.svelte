<script lang="ts">
	import { onMount } from 'svelte';
	import type { NodeDetail } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import DeviceTable from '#lib/components/DeviceTable.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import WorkloadTable from '#lib/components/WorkloadTable.svelte';
	import { formatDate, formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { factsSince, foldNodeWorkloads, layNodeStates } from '#lib/liveFold.js';
	import { deviceSizes, nodeBadge } from '#lib/nodes.js';
	import { endedNewestFirst, isLive } from '#lib/phases.js';
	import { live as liveFacts } from '#lib/state/live.svelte.js';

	const res = new OwnResource<NodeDetail>();
	res.rereadOnRunEdges();

	onMount(() => {
		void res.load();
	});

	const node = $derived(res.data ? (layNodeStates([res.data.node], liveFacts.nodes)[0] ?? res.data.node) : null);
	const workloads = $derived(res.data ? foldNodeWorkloads(res.data.workloads, factsSince(liveFacts.facts, res.readAt), res.data.node.name) : []);
	const live = $derived(workloads.filter(isLive));
	const ended = $derived(endedNewestFirst(workloads));
	const gpus = $derived((node?.devices ?? []).filter((d) => d.compute.some((c) => c.api !== 'cpu')));
	const free = $derived(gpus.filter((d) => d.availability?.state !== 'busy').length);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} />

{#if res.data && node}
	{@const n = node}
	{@const badge = nodeBadge(n)}
	<div class="page">
		<div class="stat-grid">
			<StatTile label="State" value={badge.label} sub={`${badge.closed ? 'closed to orders, ' : ''}${n.observed_at ? `seen ${formatTime(n.observed_at)}` : 'not heard yet'}`} live={badge.live} />
			<StatTile label="Registered" value={formatDate(n.registered_at)} sub={n.driver ? `driver ${n.driver}` : 'no driver reported'} />
			{#if badge.noOrders}
				<StatTile label="GPUs free" value="—" sub={badge.noOrders} />
			{:else}
				<StatTile label="GPUs free" value={`${free} / ${gpus.length}`} sub="not held by the owner" />
			{/if}
			<StatTile label="Workloads live" value={String(live.length)} sub="on this node now" live={live.length > 0} />
		</div>

		<ContentCard title="Devices" subtitle={`${n.devices.length} on ${n.name}`}>
			<DeviceTable devices={n.devices} />
		</ContentCard>

		{#if deviceSizes(n).length > 0}
			{@const sizes = deviceSizes(n)}
			<ContentCard title="Sizes" subtitle={n.smallest_size ? `What each device sells as, from ${n.smallest_size} up (WINDLET_SMALLEST_SIZE)` : 'What each device sells as, and what the next size needs'}>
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
				<WorkloadTable workloads={[...live, ...ended]} />
			{/if}
		</ContentCard>
	</div>
{/if}

<style>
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
