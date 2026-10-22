<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import SignInRequired from '$lib/components/SignInRequired.svelte';
	import { session, whenSessionResolved } from '$lib/state/session.svelte';

	let anonymous = $state(false);

	onMount(async () => {
		const state = await whenSessionResolved();
		if (state === 'authenticated' && session.user) await goto(`/tenants/${session.user.userId}/host`, { replaceState: true });
		else anonymous = true;
	});
</script>

{#if anonymous}
	<SignInRequired title="Sign in to Windlet" body="Your machines, what runs on them and what you earned, and the orders your agent placed, are here once you sign in." />
{/if}
