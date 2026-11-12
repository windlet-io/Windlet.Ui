<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { moveAfterSignUp } from '#lib/analytics.js';
	import { consent } from '#lib/consent.svelte.js';
	import { formatUserCode, landingHref, landingTarget, normaliseUserCode } from '#lib/activation.js';
	import AgentAccess from '#lib/components/AgentAccess.svelte';
	import Header from '#lib/components/Header.svelte';
	import { BRAND } from '#lib/config.js';
	import { openAuthDrawer, type AuthMode } from '#lib/state/authDrawer.svelte.js';
	import { ensureUserLoaded, session } from '#lib/state/session.svelte.js';

	const code = $derived(normaliseUserCode(page.url.searchParams.get('code')));
	const target = $derived(landingTarget(session.state, session.user, code));

	onMount(() => {
		void ensureUserLoaded();
	});

	let moving = false;
	let left = false;

	onDestroy(() => (left = true));

	$effect(() => {
		if (!target || moving) return;
		moving = true;
		const to = target;
		void moveAfterSignUp(session.user?.email ?? '', consent.status === 'accepted', () => !left, () => goto(to, { replace: true })).finally(() => (moving = false));
	});

	function signIn(mode: AuthMode) {
		openAuthDrawer(mode, landingHref(code));
	}
</script>

<svelte:head>
	<title>Approve an agent · {BRAND}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="public">
	<Header title="Approve an agent" subtitle={BRAND} />
	<main class="activate">
		{#if session.state === 'anonymous'}
			<h2 class="lead">An agent is asking to work on your Windlet account</h2>
			{#if code}
				<p class="text">It gave you this code:</p>
				<p class="code" aria-label="The agent's code">{formatUserCode(code)}</p>
			{:else}
				<p class="text">You will need the code it showed you: eight letters and digits, like XXXX-XXXX.</p>
			{/if}
			<p class="text">Sign in, or create an account if you are new here. You will then see which agent is asking, and approve or deny it.</p>
			<AgentAccess />
			<div class="actions">
				<button class="btn-primary" type="button" onclick={() => signIn('login')}>Sign in to continue</button>
				<button class="btn-secondary" type="button" onclick={() => signIn('registration')}>Create an account</button>
			</div>
			<p class="muted">A code expires about fifteen minutes after the agent asked. If yours has, ask the agent to sign in again.</p>
		{:else}
			<div class="loading"><span class="spinner-inline"></span><span>Checking your session…</span></div>
		{/if}
	</main>
</div>

<style>
	.public {
		min-height: calc(100dvh - var(--beta-bar-height, 0px));
		background: var(--color-canvas);
	}

	.activate {
		box-sizing: border-box;
		width: 100%;
		max-width: 640px;
		margin: 0 auto;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}

	.lead {
		margin: 8px 0 0;
		font-size: 1.05rem;
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.text {
		margin: 0;
		font-size: 0.9rem;
		line-height: 1.55;
		color: var(--color-text-med);
	}

	.code {
		margin: 0;
		font-family: var(--font-mono);
		font-size: 1.6rem;
		letter-spacing: 0.12em;
		color: var(--color-text-hi);
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 4px 0;
	}

	.actions button {
		flex: 1 1 160px;
	}

	.muted {
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-text-lo);
	}

	.loading {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding: 64px 0;
		color: var(--color-text-muted);
	}

	@media (min-width: 641px) {
		.activate {
			padding: 24px 32px;
		}

		.actions button {
			flex: 0 0 auto;
		}
	}
</style>
