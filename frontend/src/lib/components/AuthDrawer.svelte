<script lang="ts">
	import { BRAND } from '#lib/config.js';
	import { authDrawer, closeAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import { directory, loadOffered } from '#lib/state/directory.svelte.js';
	import DirectoryButton from './DirectoryButton.svelte';
	import HankoAuth from './HankoAuth.svelte';

	$effect(() => {
		if (authDrawer.open) void loadOffered();
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && authDrawer.open) closeAuthDrawer();
	}}
/>

{#if authDrawer.open}
	<button type="button" class="backdrop" aria-label="Close" onclick={closeAuthDrawer}></button>
	<div class="drawer" role="dialog" aria-modal="true" aria-label="Sign in or create account">
		<div class="drawer-header">
			<div class="brand">
				<img src="/assets/logo.svg" alt="" width="22" height="22" />
				<span>{BRAND}</span>
			</div>
			<button type="button" class="icon-btn" onclick={closeAuthDrawer} aria-label="Close">
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
					<line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
				</svg>
			</button>
		</div>
		<div class="tabs">
			<button type="button" class="tab" class:active={authDrawer.mode === 'login'} onclick={() => (authDrawer.mode = 'login')}>Sign in</button>
			<button type="button" class="tab" class:active={authDrawer.mode === 'registration'} onclick={() => (authDrawer.mode = 'registration')}>Create account</button>
		</div>
		<div class="body">
			<p class="agent-note">
				An AI agent signing someone in? Do not fill this in. Use Windlet's BEST endpoint from <a href="/" onclick={closeAuthDrawer}>the home page</a> and
				sign in with the device flow there: once the person approves it, you hold a key, which is a secret you never repeat.
			</p>
			{#if authDrawer.mode === 'login' && directory.connected.length > 0}
				<div class="company">
					{#each directory.connected as provider (provider)}
						<DirectoryButton {provider} intent="sign-in" returnTo={authDrawer.returnTo} />
					{/each}
					<p>With your work account, once your company has connected its directory. Otherwise sign in with your email:</p>
				</div>
			{/if}
			<HankoAuth mode={authDrawer.mode} returnTo={authDrawer.returnTo} />
		</div>
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		background: var(--color-backdrop);
		z-index: 1000;
		border: 0;
		padding: 0;
		cursor: default;
	}

	.drawer {
		position: fixed;
		top: 0;
		right: 0;
		height: 100dvh;
		width: 100vw;
		background: var(--color-bg-secondary);
		z-index: 1001;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		box-sizing: border-box;
	}

	@media (min-width: 481px) {
		.drawer {
			width: min(420px, 100vw);
			border-left: 1px solid var(--color-border);
		}
	}

	.drawer-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px 20px;
		border-bottom: 1px solid var(--color-border);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		font-weight: 600;
	}

	.tabs {
		display: flex;
		padding: 12px 20px 0;
		border-bottom: 1px solid var(--color-border);
	}

	.tab {
		flex: 1;
		padding: 0 0 10px;
		border-bottom: 2px solid transparent;
		font-size: 14px;
		font-weight: 500;
		color: var(--color-text-secondary);
	}

	.tab.active {
		color: var(--color-accent);
		border-bottom-color: var(--color-accent);
	}

	.body {
		padding: 24px 20px;
		flex: 1;
	}

	.company {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-bottom: 20px;
	}

	.company p {
		margin: 4px 0 0;
		font-size: 0.8rem;
		color: var(--color-text-secondary);
	}

	.agent-note {
		margin: 0 0 20px;
		font-size: 11px;
		line-height: 1.6;
		color: var(--color-text-muted);
		overflow-wrap: anywhere;
	}
</style>
