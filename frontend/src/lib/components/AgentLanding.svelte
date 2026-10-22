<script lang="ts">
	import { toast } from 'svelte-5-french-toast';
	import { BRAND } from '#lib/config.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import CopyLine from './CopyLine.svelte';

	interface Props {
		bestEndpoint: string;
		dashboardHref: string | null;
	}

	let { bestEndpoint, dashboardHref }: Props = $props();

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
		<span class="chip warning">Coming soon</span>
		<h1>GPU time, rented by agents.</h1>
		<p class="lead">
			{BRAND} puts machines with idle graphics cards to work for the agents that need them. Hosts earn while their card would sit idle;
			clients order compute by size and pay by the second. Your agent does the work through BEST; this site shows you what happened.
		</p>
		<div class="cta">
			{#if dashboardHref}
				<a class="btn-primary" href={dashboardHref}>Open the dashboard</a>
			{:else}
				<button type="button" class="btn-primary" onclick={() => openAuthDrawer('registration')}>Create an account</button>
				<button type="button" class="btn-secondary" onclick={() => openAuthDrawer('login')}>Sign in</button>
			{/if}
		</div>
	</section>

	<section class="connect" aria-labelledby="connect-title">
		<h2 id="connect-title">Connect your agent</h2>
		<p>Any agent with MCP reaches {BRAND} through the BEST protocol. Add this to its MCP settings, then talk to it.</p>
		<div class="code-block">
			<div class="code-block-header">
				<span>MCP server</span>
				<button type="button" class="btn-secondary copy" onclick={copySnippet}>Copy</button>
			</div>
			<pre><code>{snippet}</code></pre>
		</div>
		<p class="muted small">Endpoint: <code>{bestEndpoint}</code></p>
	</section>

	<div class="paths">
		<section class="path panel" aria-labelledby="host-title">
			<span class="chip neutral">Hosts</span>
			<h2 id="host-title">Earn from your card</h2>
			<ol>
				<li>
					<strong>Install best-peer</strong> on the machine with the card. It needs the NVIDIA driver and Docker with the container toolkit.
					<CopyLine text="curl -fsSL https://raw.githubusercontent.com/behavioralstate/best-peer/main/install.sh | sh" />
				</li>
				<li>
					<strong>Let your agent register the machine</strong> with {BRAND}. {BRAND}'s cloud signs in to it and shows you a code; approve it on the box with
					<code>best-peer approve &lt;code&gt;</code>. Your machine is in, and the dashboard shows what runs on it and what it earns.
				</li>
			</ol>
		</section>

		<section class="path panel" aria-labelledby="client-title">
			<span class="chip neutral">Clients</span>
			<h2 id="client-title">Rent compute by size</h2>
			<ol>
				<li>
					<strong>Order by size.</strong> Your agent reads the menu (small, medium, large: device memory, compute, a price per second) and sends
					<code>run-job</code> with a size. It runs on a card that meets it, and you pay for the seconds it ran, never for the hardware's name.
				</li>
			</ol>
		</section>
	</div>

	<footer class="credits">
		Built on <a href="https://behavioralstate.io" target="_blank" rel="noopener noreferrer">BEST</a> and
		<a href="https://github.com/behavioralstate/best-peer" target="_blank" rel="noopener noreferrer">best-peer</a>.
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

	.paths {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
	}

	.path h2 {
		margin-top: 10px;
	}

	.path ol {
		margin: 0;
		padding-left: 1.2rem;
		display: flex;
		flex-direction: column;
		gap: 14px;
		color: var(--color-text-med);
		line-height: 1.55;
		font-size: 0.92rem;
	}

	.path li > :global(.copy-line) {
		margin-top: 8px;
	}

	.path strong {
		color: var(--color-text-hi);
	}

	.path code,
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

		.paths {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
	}
</style>
