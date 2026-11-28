<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountNodes } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import NodeCard from '#lib/components/NodeCard.svelte';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import TeamUsage from '#lib/components/TeamUsage.svelte';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { layNodeStates } from '#lib/liveFold.js';
	import { layNodeReadings } from '#lib/nodeReadings.js';
	import { retiredApart } from '#lib/nodes.js';
	import { live } from '#lib/state/live.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';

	const res = new OwnResource<AccountNodes>();
	res.rereadOnNodeChanges();
	const accountId = $derived(page.params.accountId ?? '');

	onMount(() => {
		void res.load();
	});

	const nodes = $derived(layNodeReadings(layNodeStates(res.data?.nodes ?? [], live.nodes), live.nodeReadings, res.askedTold));
	const apart = $derived(retiredApart(nodes));
	const nodePaging = new Paging('host-nodes');
	const nodesShown = $derived(nodePaging.of(apart.serving));
	const retiredPaging = new Paging('host-retired');
	const retiredShown = $derived(retiredPaging.of(apart.retired));
</script>

<PageIntro label="About machines" text="A node is a GPU machine of yours connected to Windlet. It runs this account's jobs." />

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see your nodes." />

{#if res.data}
	{#if nodes.length === 0}
		<div class="panel">
			<EmptyState
				title="No node yet"
				description="Name a node under Bring a machine on: it gives the key once, with the steps that install the node on your machine. The node shows here once registered, then up or lost as Windlet hears from it."
			>
				<a class="btn-secondary" href={accountHref(accountId, 'host/keys')}>Add a node</a>
			</EmptyState>
		</div>
	{:else}
		{#if apart.serving.length > 0}
			<div class="nodes">
				{#each nodesShown.items as n (n.name)}
					<NodeCard node={n} href={accountHref(accountId, `host/nodes/${n.name}`)} />
				{/each}
			</div>
			<Pager shown={nodesShown} paging={nodePaging} label="Pages of nodes" />
		{:else}
			<div class="panel">
				<EmptyState title="No node serving" description="Every node of this account is retired. Add one under Bring a machine on.">
					<a class="btn-secondary" href={accountHref(accountId, 'host/keys')}>Add a node</a>
				</EmptyState>
			</div>
		{/if}
		<TeamUsage {accountId} />
		{#if apart.retired.length > 0}
			<ContentCard title="Retired" badge={String(apart.retired.length)} collapsible startFolded>
				<div class="nodes">
					{#each retiredShown.items as n (n.name)}
						<NodeCard node={n} href={accountHref(accountId, `host/nodes/${n.name}`)} />
					{/each}
				</div>
				<Pager shown={retiredShown} paging={retiredPaging} label="Pages of retired nodes" />
			</ContentCard>
		{/if}
	{/if}
{/if}

<style>
	.nodes {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
		gap: 12px;
	}
</style>
