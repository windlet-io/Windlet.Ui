<script lang="ts">
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import ConnectCard from './ConnectCard.svelte';

	interface Props {
		bestEndpoint: string;
		dashboardHref: string | null;
	}

	let { bestEndpoint, dashboardHref }: Props = $props();
</script>

<main class="landing">
	<section class="hero">
		<h1>Your group's own GPUs.</h1>
		<p class="lead">Shared with people you know, run by you and your agents.</p>
		<div class="cta">
			{#if dashboardHref}
				<a class="btn-primary" href={dashboardHref}>Open your account</a>
			{:else}
				<button type="button" class="btn-primary" onclick={() => openAuthDrawer('registration')}>Create an account</button>
				<button type="button" class="btn-secondary" onclick={() => openAuthDrawer('login')}>Sign in</button>
			{/if}
		</div>
	</section>

	<section class="how" aria-label="How it works">
		<div>
			<h2>Bring your machines</h2>
			<p>A GPU machine of yours joins with one paste, and takes only your group's jobs.</p>
		</div>
		<div>
			<h2>Invite people you know</h2>
			<p>A workspace holds your group's machines, its jobs and who is in it. You decide who that is.</p>
		</div>
		<div>
			<h2>Let your agents run it</h2>
			<p>You or your agent start a job from a terminal, and follow its logs and results as it runs.</p>
		</div>
	</section>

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

	.how {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 20px;
	}

	.how h2 {
		margin: 0 0 6px;
		font-size: 1.05rem;
	}

	.how p {
		margin: 0;
		line-height: 1.55;
		color: var(--color-text-med);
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

		.how {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 32px;
		}
	}
</style>
