<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { HostHistory } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import WorkloadTable from '#lib/components/host/WorkloadTable.svelte';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { isLive, upsertBy } from '#lib/phases.js';
	import { windletHub } from '#lib/windletHub.js';

	const res = new OwnResource<HostHistory>();
	const root = $derived(`/tenants/${page.params.tenantId}`);

	onMount(() => {
		void res.load();
		return windletHub.on('WorkloadPhaseChanged', (m) => {
			if (!res.data || m.role !== 'host' || isLive(m.workload)) return;
			res.data = { workloads: upsertBy(res.data.workloads, m.workload, (w) => w.order) };
		});
	});

	const ended = $derived(
		(res.data?.workloads ?? []).filter((w) => !isLive(w)).sort((a, b) => (b.ended_at ?? '').localeCompare(a.ended_at ?? ''))
	);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} />

{#if res.data}
	<ContentCard title="Ended workloads" subtitle="Every client job that ran on your machines, newest first" badge={String(ended.length)}>
		{#if ended.length === 0}
			<EmptyState title="No history yet" description="Jobs that finish, fail, are stopped or lose their machine are listed here." />
		{:else}
			<WorkloadTable workloads={ended} machineHref={(peer) => `${root}/host/machines/${peer}`} ended />
		{/if}
	</ContentCard>
{/if}
