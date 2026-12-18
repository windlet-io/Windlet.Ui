<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import DirectoryButton from '#lib/components/DirectoryButton.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import NotInWorkspace from '#lib/components/NotInWorkspace.svelte';
	import { providerName } from '#lib/directory.js';
	import { accountHref } from '#lib/navItems.js';
	import { directory } from '#lib/state/directory.svelte.js';
	import { session } from '#lib/state/session.svelte.js';
	import { isShut } from '#lib/state/workspaces.svelte.js';

	let { children }: { children: Snippet } = $props();

	const accountId = $derived(page.params.accountId ?? '');
	const asks = $derived(directory.asks[accountId]);
</script>

{#if isShut(accountId) && session.user}
	<NotInWorkspace home={session.user.accountId} />
{:else if asks && session.user}
	<Notice
		title={`Sign in with ${providerName(asks)} to open this workspace`}
		text={`Its owner connected it to your company's ${providerName(asks)} directory. Sign in with your work account: you stay the person you are here, and your own account is as you left it.`}
	>
		<DirectoryButton provider={asks} intent="link" workspace={accountId} />
		<a class="btn-secondary" href={accountHref(session.user.accountId)}>Your account</a>
	</Notice>
{:else}
	{#key accountId}
		{@render children()}
	{/key}
{/if}
