<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import NotInWorkspace from '#lib/components/NotInWorkspace.svelte';
	import { session } from '#lib/state/session.svelte.js';
	import { isShut } from '#lib/state/workspaces.svelte.js';

	let { children }: { children: Snippet } = $props();

	const accountId = $derived(page.params.accountId ?? '');
</script>

{#if isShut(accountId) && session.user}
	<NotInWorkspace home={session.user.accountId} />
{:else}
	{#key accountId}
		{@render children()}
	{/key}
{/if}
