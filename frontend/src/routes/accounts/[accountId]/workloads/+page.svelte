<script lang="ts">
	import { onMount } from 'svelte';
	import type { AccountWorkloads, WorkloadPhase } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import OrderTable from '#lib/components/OrderTable.svelte';
	import { factsSince, foldOrders } from '#lib/liveFold.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { isLive, PHASE_LABEL } from '#lib/phases.js';
	import { live as liveFacts } from '#lib/state/live.svelte.js';

	const res = new OwnResource<AccountWorkloads>();
	res.rereadOnRunEdges();

	const PHASES: { phase: Exclude<WorkloadPhase, 'ended'>; subtitle: string }[] = [
		{ phase: 'running', subtitle: 'Billing by the second from JobStarted' },
		{ phase: 'pulling', subtitle: 'Placed on a device, fetching the image and inputs' },
		{ phase: 'queued', subtitle: 'Waiting for a device that meets the size' }
	];

	onMount(() => {
		void res.load();
	});

	const live = $derived(foldOrders(res.data?.workloads ?? [], factsSince(liveFacts.facts, res.readAt)).filter(isLive));
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see what your orders are running." />

{#if res.data}
	<div class="page">
		{#if live.length === 0}
			<div class="panel"><EmptyState title="Nothing running" description="A workload shows here from the moment its order is queued until it ends." /></div>
		{:else}
			{#each PHASES as p (p.phase)}
				{@const rows = live.filter((o) => o.phase === p.phase)}
				<ContentCard title={PHASE_LABEL[p.phase]} subtitle={p.subtitle} badge={String(rows.length)}>
					{#if rows.length === 0}
						<EmptyState title={`Nothing ${PHASE_LABEL[p.phase].toLowerCase()}`} />
					{:else}
						<OrderTable orders={rows} showStop />
					{/if}
				</ContentCard>
			{/each}
		{/if}
	</div>
{/if}
