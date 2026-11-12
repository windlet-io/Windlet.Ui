<script lang="ts">
	import { DOCS_PATH, GUIDE_INDEX, guideHref } from '#lib/docs.js';
	import { FAQ, POINTS, TRY_IT } from '#lib/landing.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import ConnectCard from './ConnectCard.svelte';

	interface Props {
		bestEndpoint: string;
		dashboardHref: string | null;
		playgroundHref: string | null;
	}

	let { bestEndpoint, dashboardHref, playgroundHref }: Props = $props();
</script>

<main class="landing">
	<section class="hero">
		<h1>Run AI jobs on your team's own GPUs.</h1>
		<p class="lead">
			Connect the GPU machines you already have with one command. Your team and their AI agents run training and inference on them from the
			terminal, with live logs. <strong>Free.</strong>
		</p>
		<div class="cta">
			{#if dashboardHref}
				<a class="btn-primary" href={dashboardHref}>Open your account</a>
			{:else}
				<button type="button" class="btn-primary" onclick={() => openAuthDrawer('registration')}>Connect a machine, free</button>
				<button type="button" class="btn-secondary" onclick={() => openAuthDrawer('login')}>Sign in</button>
			{/if}
		</div>
	</section>

	<section class="how" aria-label="How it works">
		{#each POINTS as point (point.title)}
			<div>
				<h2>{point.title}</h2>
				<p>{point.text}</p>
			</div>
		{/each}
	</section>

	<section class="try" aria-labelledby="try-title">
		<div>
			<h2 id="try-title">{TRY_IT.title}</h2>
			<p>{TRY_IT.text}</p>
		</div>
		{#if playgroundHref}
			<a class="btn-secondary" href={playgroundHref}>Open the Playground</a>
		{:else}
			<button type="button" class="btn-secondary" onclick={() => openAuthDrawer('registration')}>Create an account</button>
		{/if}
	</section>

	<ConnectCard {bestEndpoint} />

	<section class="faq" aria-labelledby="faq-title">
		<h2 id="faq-title">Questions</h2>
		{#each FAQ as item (item.question)}
			<details>
				<summary>{item.question}</summary>
				<p>{item.answer}</p>
			</details>
		{/each}
	</section>

	<nav class="guides" aria-labelledby="guides-title">
		<h2 id="guides-title"><a href={DOCS_PATH}>Guides</a></h2>
		<ul>
			{#each GUIDE_INDEX as guide (guide.slug)}
				<li><a href={guideHref(guide.slug)}>{guide.title}</a></li>
			{/each}
		</ul>
	</nav>

	<footer class="credits">
		Built on <a href="https://behavioralstate.io" target="_blank" rel="noopener noreferrer">BEST</a>, the open protocol for agents.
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
		max-width: 18ch;
	}

	.lead {
		margin: 0;
		max-width: 680px;
		font-size: 1.02rem;
		line-height: 1.6;
		color: var(--color-text-med);
	}

	.lead strong {
		color: var(--color-text-hi);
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

	.how h2,
	.try h2 {
		margin: 0 0 6px;
		font-size: 1.05rem;
	}

	.how p,
	.try p {
		margin: 0;
		line-height: 1.55;
		color: var(--color-text-med);
	}

	.try {
		display: grid;
		gap: 14px;
		justify-items: start;
		padding: 16px;
		border: 1px solid var(--color-border);
		border-left: 3px solid var(--color-accent);
		border-radius: 8px;
		background: var(--color-surface-subtle);
	}

	.try p {
		max-width: 680px;
	}

	.faq h2 {
		margin: 0 0 8px;
		font-size: 1.05rem;
	}

	.faq details {
		border-top: 1px solid var(--color-border);
		padding: 12px 0;
	}

	.faq details:last-child {
		border-bottom: 1px solid var(--color-border);
	}

	.faq summary {
		cursor: pointer;
		font-weight: 600;
	}

	.faq details p {
		margin: 8px 0 0;
		max-width: 760px;
		line-height: 1.55;
		color: var(--color-text-med);
	}

	.guides h2 {
		margin: 0 0 8px;
		font-size: 1.05rem;
	}

	.guides h2 a {
		color: inherit;
	}

	.guides ul {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 24px;
		margin: 0;
		padding: 0;
		list-style: none;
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

		.try {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
			padding: 20px 24px;
		}
	}
</style>
