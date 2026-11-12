<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { signedUpMarked, signUpReported } from '#lib/analytics.js';
	import SignInRequired from '#lib/components/SignInRequired.svelte';
	import { consent } from '#lib/consent.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { session, whenSessionResolved } from '#lib/state/session.svelte.js';

	let anonymous = $state(false);

	onMount(async () => {
		const state = await whenSessionResolved();
		if (state !== 'authenticated' || !session.user) {
			anonymous = true;
			return;
		}
		if (signedUpMarked()) await signUpReported(session.user.email, consent.status === 'accepted');
		await goto(accountHref(session.user.accountId), { replace: true });
	});
</script>

{#if anonymous}
	<SignInRequired title="Sign in to Windlet" body="Your orders and the workloads they run are here once you sign in." />
{/if}
