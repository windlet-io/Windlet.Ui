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
	import { NODE_STATE_LABEL } from '#lib/nodes.js';
	import { isLive } from '#lib/phases.js';
	import { live as liveFacts } from '#lib/state/live.svelte.js';

	const res = new OwnResource<NodeDetail>();
	res.rereadOnRunEdges();

	onMount(() => {
		void res.load();
	});

	const node = $derived(res.data ? (layNodeStates([res.data.node], liveFacts.nodes)[0] ?? res.data.node) : null);
	const workloads = $derived(res.data ? foldNodeWorkloads(res.data.workloads, factsSince(liveFacts.facts, res.readAt), res.data.node.name) : []);
	const live = $derived(workloads.filter(isLive));
	const ended = $derived(workloads.filter((w) => !isLive(w)).sort((a, b) => (b.ended_at ?? '').localeCompare(a.ended_at ?? '')));
	const gpus = $derived((node?.devices ?? []).filter((d) => d.compute.some((c) => c.api !== 'cpu')));
	const free = $derived(gpus.filter((d) => d.availability?.state !== 'busy').length);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} />

{#if res.data && node}
	{@const n = node}
	<div class="page">
		<div class="stat-grid">
			<StatTile label="State" value={NODE_STATE_LABEL[n.state]} sub={n.observed_at ? `seen ${formatTime(n.observed_at)}` : 'not heard yet'} live={n.state === 'up'} />
			<StatTile label="Registered" value={formatDate(n.registered_at)} sub={n.driver ? `driver ${n.driver}` : 'no driver reported'} />
			<StatTile label="GPUs free" value={`${free} / ${gpus.length}`} sub="not held by the owner" />
			<StatTile label="Workloads live" value={String(live.length)} sub="on this node now" live={live.length > 0} />
		</div>

		<ContentCard title="Devices" subtitle={`${n.devices.length} on ${n.name}`}>
			<DeviceTable devices={n.devices} />
		</ContentCard>

		<ContentCard title="Workloads on this node" subtitle="Live first, as the platform places them">
			{#if live.length === 0 && ended.length === 0}
				<EmptyState title="Nothing has run here" description="A workload placed on this node shows up here, from queued to ended." />
			{:else}
				<WorkloadTable workloads={[...live, ...ended]} />
			{/if}
		</ContentCard>
	</div>
{/if}
