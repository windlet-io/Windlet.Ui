<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import SignInRequired from '#lib/components/SignInRequired.svelte';
	import { accountHref } from '#lib/navItems.js';
	import { session, whenSessionResolved } from '#lib/state/session.svelte.js';

	let anonymous = $state(false);

	onMount(async () => {
		const state = await whenSessionResolved();
		if (state === 'authenticated' && session.user) await goto(accountHref(session.user.accountId), { replace: true });
		else anonymous = true;
	});
</script>

{#if anonymous}
	<SignInRequired title="Sign in to Windlet" body="Your orders, the workloads they run, your bill and your nodes are here once you sign in." />
{/if}
