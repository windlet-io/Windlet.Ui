<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountNodes } from '#lib/apiTypes.js';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import NodeCard from '#lib/components/NodeCard.svelte';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { applyNodeState } from '#lib/nodes.js';
	import { windletHub } from '#lib/windletHub.js';

	const res = new OwnResource<AccountNodes>();
	const accountId = $derived(page.params.accountId ?? '');

	onMount(() => {
		void res.load();
		return windletHub.on('NodeStateChanged', (m) => {
			if (res.data) res.data = { nodes: applyNodeState(res.data.nodes, m.node) };
		});
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see your nodes." />

{#if res.data}
	{#if res.data.nodes.length === 0}
		<div class="panel">
			<EmptyState title="No node yet" description="A node registers with Windlet from the machine it runs on. It shows here once it has, then up or lost as Windlet sees it." />
		</div>
	{:else}
		<div class="nodes">
			{#each res.data.nodes as n (n.name)}
				<NodeCard node={n} href={accountHref(accountId, `nodes/${n.name}`)} />
			{/each}
		</div>
	{/if}
{/if}

<style>
	.nodes {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
		gap: 12px;
	}
</style>
