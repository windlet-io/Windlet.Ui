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
	import { applyNodeState, NODE_STATE_LABEL } from '#lib/nodes.js';
	import { isLive, upsertBy } from '#lib/phases.js';
	import { windletHub } from '#lib/windletHub.js';

	const res = new OwnResource<NodeDetail>();

	onMount(() => {
		void res.load();
		const offs = [
			windletHub.on('NodeStateChanged', (m) => {
				if (!res.data || m.node.name !== res.data.node.name) return;
				const [node] = applyNodeState([res.data.node], m.node);
				if (node) res.data = { ...res.data, node };
			}),
			windletHub.on('WorkloadPhaseChanged', (m) => {
				if (!res.data || m.workload.node !== res.data.node.name) return;
				res.data = { ...res.data, workloads: upsertBy(res.data.workloads, m.workload, (w) => w.order) };
			})
		];
		return () => offs.forEach((off) => off());
	});

	const live = $derived((res.data?.workloads ?? []).filter(isLive));
	const ended = $derived((res.data?.workloads ?? []).filter((w) => !isLive(w)).sort((a, b) => (b.ended_at ?? '').localeCompare(a.ended_at ?? '')));
	const gpus = $derived((res.data?.node.devices ?? []).filter((d) => d.compute.some((c) => c.api !== 'cpu')));
	const free = $derived(gpus.filter((d) => d.availability?.state !== 'busy').length);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} />

{#if res.data}
	{@const n = res.data.node}
	<div class="page">
		<div class="stat-grid">
			<StatTile label="State" value={NODE_STATE_LABEL[n.state]} sub={`seen ${formatTime(n.observed_at)}`} live={n.state === 'up'} />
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
