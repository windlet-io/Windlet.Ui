<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountNodes } from '#lib/apiTypes.js';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import NodeCard from '#lib/components/NodeCard.svelte';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { layNodeStates } from '#lib/liveFold.js';
	import { retiredLast } from '#lib/nodes.js';
	import { live } from '#lib/state/live.svelte.js';

	const res = new OwnResource<AccountNodes>();
	const accountId = $derived(page.params.accountId ?? '');

	onMount(() => {
		void res.load();
	});

	const nodes = $derived(retiredLast(layNodeStates(res.data?.nodes ?? [], live.nodes)));
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see your nodes." />

{#if res.data}
	{#if nodes.length === 0}
		<div class="panel">
			<EmptyState
				title="No node yet"
				description="Register a node by its name on your account page and give the machine the key it is shown. It shows here once registered, then up or lost as Windlet hears from it."
			>
				<a class="btn-secondary" href={accountHref(accountId, 'account')}>Register a node on your account page</a>
			</EmptyState>
		</div>
	{:else}
		<div class="nodes">
			{#each nodes as n (n.name)}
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
