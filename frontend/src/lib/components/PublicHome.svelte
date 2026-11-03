<script lang="ts">
	import type { Menu } from '#lib/apiTypes.js';
	import { BRAND } from '#lib/config.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import ConnectCard from './ConnectCard.svelte';
	import MenuCard from './MenuCard.svelte';

	interface Props {
		bestEndpoint: string;
		dashboardHref: string | null;
		menu: Menu | null;
		menuUnavailable?: boolean;
	}

	let { bestEndpoint, dashboardHref, menu, menuUnavailable = false }: Props = $props();
</script>

<main class="landing">
	<section class="hero">
		<h1>GPU workloads, by the second.</h1>
		<p class="lead">
			{BRAND} sells GPU time by size: pick a size from the menu, run a workload, pay for the seconds it ran. Based in the UK, with our GPU fleet in the EU.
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

	<MenuCard
		{menu}
		anchor="menu"
		subtitle="Each size shows its device memory and its price per hour. You pay per second while a workload runs. Now: it can start at once. Queue: it waits for room, and says why when a booking is not the whole of it. Not offered: no device can take this size at the moment."
		unavailable={menuUnavailable}
		unavailableText="The platform did not answer. Reload in a moment."
		emptyTitle="No menu yet"
		emptyText="The sizes on sale show here as soon as the platform publishes them."
	/>

	<ConnectCard {bestEndpoint} />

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
