<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { moveAfterSignUp } from '#lib/analytics.js';
	import SignInRequired from '#lib/components/SignInRequired.svelte';
	import { consent } from '#lib/consent.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { session, whenSessionResolved } from '#lib/state/session.svelte.js';

	let anonymous = $state(false);
	let left = false;

	onDestroy(() => (left = true));

	onMount(async () => {
		const state = await whenSessionResolved();
		if (state !== 'authenticated' || !session.user) {
			anonymous = true;
			return;
		}
		const href = accountHref(session.user.accountId);
		await moveAfterSignUp(session.user.email, consent.status === 'accepted', () => !left, () => goto(href, { replace: true }));
	});
</script>

{#if anonymous}
	<SignInRequired title="Sign in to Windlet" body="Your orders and the workloads they run are here once you sign in." />
{/if}
