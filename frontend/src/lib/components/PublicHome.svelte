<script lang="ts">
	import { toast } from 'svelte-5-french-toast';
	import { INSTALL_BEST, INSTALL_BEST_WINDOWS, signUpCommand } from '#lib/agentCommands.js';
	import type { Menu } from '#lib/apiTypes.js';
	import { binsOf } from '#lib/menu.js';
	import { menuView } from '#lib/state/menuView.svelte.js';
	import { BRAND } from '#lib/config.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import EmptyState from './EmptyState.svelte';
	import MenuBins from './MenuBins.svelte';
	import MenuTable from './MenuTable.svelte';
	import MenuViewToggle from './MenuViewToggle.svelte';

	interface Props {
		bestEndpoint: string;
		dashboardHref: string | null;
		menu: Menu | null;
		menuUnavailable?: boolean;
	}

	let { bestEndpoint, dashboardHref, menu, menuUnavailable = false }: Props = $props();

	const signUp = $derived(signUpCommand(bestEndpoint));
	const bins = $derived(menu ? binsOf(menu) !== null : false);

	async function copy(line: string) {
		try {
			await navigator.clipboard.writeText(line);
			toast.success('Copied: paste it into a terminal.');
		} catch {
			toast.error('Could not copy: select the line and copy it by hand.');
		}
	}
</script>

<main class="landing">
	<section class="hero">
		<h1>GPU workloads, by the second.</h1>
		<p class="lead">
			{BRAND} sells GPU time by size: pick a size from the menu, run a workload, pay for the seconds it ran.
		</p>
		<div class="cta">
			{#if dashboardHref}
				<a class="btn-primary" href={dashboardHref}>Open your account</a>
			{:else}
				<button type="button" class="btn-primary" onclick={() => openAuthDrawer('registration')}>Create an account</button>
				<button type="button" class="btn-secondary" onclick={() => openAuthDrawer('login')}>Sign in</button>
			{/if}
		</div>
	</section>

	<section class="menu" aria-labelledby="menu-title">
		<div class="menu-head">
			<h2 id="menu-title">The menu</h2>
			{#if menu?.currency}<span class="chip neutral">{menu.currency}</span>{/if}
			{#if bins}<span class="menu-view"><MenuViewToggle /></span>{/if}
		</div>
		<p class="muted small">Each size is a floor a device meets.</p>
		<div class="panel">
			{#if menu && menu.currency && menu.sizes.length > 0}
				{#if bins && menuView.current === 'bins'}
					<MenuBins menu={{ ...menu, currency: menu.currency }} />
				{:else}
					<MenuTable menu={{ ...menu, currency: menu.currency }} />
				{/if}
			{:else if menuUnavailable}
				<EmptyState title="The menu could not be read" description="The platform did not answer. Reload in a moment." />
			{:else}
				<EmptyState title="No menu yet" description="The sizes on sale show here as soon as the platform publishes them." />
			{/if}
		</div>
	</section>

	<section class="connect" aria-labelledby="connect-title">
		<h2 id="connect-title">Connect your agent</h2>
		<p>Two lines in a terminal, yours or your agent’s. The second prints a link: open it, sign up or sign in, and approve.</p>
		<div class="code-block">
			<div class="code-block-header">
				<span>1. Install best</span>
				<button type="button" class="btn-secondary copy" onclick={() => copy(INSTALL_BEST)}>Copy</button>
			</div>
			<pre><code>{INSTALL_BEST}</code></pre>
		</div>
		<p class="muted small">On Windows, in PowerShell: <code>{INSTALL_BEST_WINDOWS}</code></p>
		<div class="code-block">
			<div class="code-block-header">
				<span>2. Sign up</span>
				<button type="button" class="btn-secondary copy" onclick={() => copy(signUp)}>Copy</button>
			</div>
			<pre><code>{signUp}</code></pre>
		</div>
	</section>

	<footer class="credits">
		Built on <a href="https://behavioralstate.io" target="_blank" rel="noopener noreferrer">BEST</a>.
	</footer>
</main>

<style>
	.landing {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 24px;
		padding: 24px 16px 48px;
		box-sizing: border-box;
		width: 100%;
		max-width: 1100px;
		margin: 0 auto;
	}

	.hero h1 {
		margin: 12px 0 8px;
		font-size: 2rem;
		line-height: 1.15;
		letter-spacing: -0.02em;
	}

	.lead {
		margin: 0;
		max-width: 680px;
		font-size: 1.02rem;
		line-height: 1.6;
		color: var(--color-text-med);
	}

	.cta {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 20px;
	}

	h2 {
		margin: 0 0 8px;
		font-size: 1.15rem;
	}

	.connect p {
		margin: 0 0 12px;
		color: var(--color-text-med);
		line-height: 1.55;
	}

	.connect .code-block + p {
		margin-top: 8px;
	}

	.copy {
		padding: 4px 10px;
		font-size: 0.75rem;
		text-transform: none;
		letter-spacing: 0;
	}

	.small {
		font-size: 0.8rem;
		overflow-wrap: anywhere;
	}

	.menu-head {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.menu-head h2 {
		margin: 0;
	}

	.menu-view {
		margin-left: auto;
	}

	.menu > .small {
		margin: 6px 0 12px;
	}

	.small code {
		overflow-wrap: anywhere;
	}

	.credits {
		font-size: 0.82rem;
		color: var(--color-text-lo);
	}

	@media (min-width: 769px) {
		.landing {
			padding: 48px 24px 64px;
			gap: 32px;
		}

		.hero h1 {
			font-size: 2.8rem;
		}
	}
</style>
