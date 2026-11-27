<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { signUpLanding } from '#lib/analytics.js';
	import SignInRequired from '#lib/components/SignInRequired.svelte';
	import { consent } from '#lib/consent.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { session, whenSessionResolved } from '#lib/state/session.svelte.js';
	import { loadWorkspaces, shownAccount } from '#lib/state/workspaces.svelte.js';

	let anonymous = $state(false);
	const landing = signUpLanding();

	onDestroy(landing.leave);

	onMount(async () => {
		const state = await whenSessionResolved();
		if (state !== 'authenticated' || !session.user) {
			anonymous = true;
			return;
		}
		await loadWorkspaces(session.user.accountId, 0);
		const href = accountHref(shownAccount('/accounts'));
		await landing.move(session.user.email, consent.status === 'accepted', () => goto(href, { replace: true }));
	});
</script>

{#if anonymous}
	<SignInRequired title="Sign in to Windlet" body="Your orders and the workloads they run are here once you sign in." />
{/if}
