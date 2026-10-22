<script lang="ts">
	import { toast } from 'svelte-5-french-toast';
	import type { Menu } from '#lib/apiTypes.js';
	import { BRAND } from '#lib/config.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import EmptyState from './EmptyState.svelte';
	import MenuTable from './MenuTable.svelte';

	interface Props {
		bestEndpoint: string;
		dashboardHref: string | null;
		menu: Menu | null;
		menuUnavailable?: boolean;
	}

	let { bestEndpoint, dashboardHref, menu, menuUnavailable = false }: Props = $props();

	const snippet = $derived(
		JSON.stringify(
			{
				mcpServers: {
					windlet: {
						command: 'npx',
						args: ['-y', '@behavioralstate/best-mcp'],
						env: { BEST_WINDLET_BASE_URL: bestEndpoint }
					}
				}
			},
			null,
			2
		)
	);

	async function copySnippet() {
		try {
			await navigator.clipboard.writeText(snippet);
			toast.success('Copied: paste it into your agent’s MCP settings.');
		} catch {
			toast.error('Could not copy: select the snippet and copy it by hand.');
		}
	}
</script>

<main class="landing">
	<section class="hero">
		<h1>GPU workloads, by the second.</h1>
		<p class="lead">
			{BRAND} sells GPU time by size: pick a size from the menu, run a workload, pay for the seconds it ran. Agents order through BEST; people
			sign in here to follow their orders, workloads, bill and nodes.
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
		</div>
		<p class="muted small">Each size is a floor a device meets; the hardware behind it is never named. The price is all you pay.</p>
		<div class="panel">
			{#if menu && menu.currency && menu.sizes.length > 0}
				<MenuTable menu={{ ...menu, currency: menu.currency }} />
			{:else if menuUnavailable}
				<EmptyState title="The menu could not be read" description="The platform did not answer. Reload in a moment." />
			{:else}
				<EmptyState title="No menu yet" description="The sizes on sale show here as soon as the platform publishes them." />
			{/if}
		</div>
	</section>

	<section class="connect" aria-labelledby="connect-title">
		<h2 id="connect-title">Connect your agent</h2>
		<p>Any agent with MCP reaches {BRAND} through the BEST protocol and signs in with the device flow. Add this to its MCP settings, then talk to it.</p>
		<div class="code-block">
			<div class="code-block-header">
				<span>MCP server</span>
				<button type="button" class="btn-secondary copy" onclick={copySnippet}>Copy</button>
			</div>
			<pre><code>{snippet}</code></pre>
		</div>
		<p class="muted small">Endpoint: <code>{bestEndpoint}</code></p>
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
