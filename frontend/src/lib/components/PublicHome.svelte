<script lang="ts">
	import { DOCS_PATH, GUIDE_INDEX, guideHref } from '#lib/docs.js';
	import { FAQ, ON_YOUR_MACHINE, STEPS, TRY_IT } from '#lib/landing.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import ConnectCard from './ConnectCard.svelte';
	import HeroRun from './HeroRun.svelte';

	interface Props {
		bestEndpoint: string;
		dashboardHref: string | null;
		playgroundHref: string | null;
	}

	let { bestEndpoint, dashboardHref, playgroundHref }: Props = $props();
</script>

<main class="landing">
	<section class="hero">
		<div class="pitch">
			<h1>Run AI jobs on your team's own GPUs.</h1>
			<p class="lead">
				Connect the GPU machines you already have with one command, alone or as a team. You and your AI agents then train, fine-tune and serve
				models on them from the terminal, with live logs and charts. <strong>Free while in beta.</strong>
			</p>
			<div class="cta">
				{#if dashboardHref}
					<a class="btn-primary" href={dashboardHref}>Open your account</a>
				{:else}
					<button type="button" class="btn-primary" onclick={() => openAuthDrawer('registration')}>Get started, free</button>
					<a class="btn-secondary" href="#how">How it works</a>
				{/if}
			</div>
		</div>
		<HeroRun />
	</section>

	<section class="how" id="how" aria-labelledby="how-title">
		<h2 id="how-title">How it works</h2>
		<ol class="steps">
			{#each STEPS as step, i (step.title)}
				<li>
					<span class="n" aria-hidden="true">{i + 1}</span>
					<div>
						<h3>{step.title}</h3>
						<p>{step.text}</p>
					</div>
				</li>
			{/each}
		</ol>
		{#if !dashboardHref}
			<div class="cta">
				<button type="button" class="btn-primary" onclick={() => openAuthDrawer('registration')}>Create your account</button>
				<span class="aside">or let your agent do it: the commands below sign you up too.</span>
			</div>
		{/if}
	</section>

	<ConnectCard {bestEndpoint} />

	<section class="machine" aria-labelledby="machine-title">
		<h2 id="machine-title">What runs on your machine</h2>
		<ul>
			{#each ON_YOUR_MACHINE as point (point.title)}
				<li>
					<h3>{point.title}</h3>
					<p>{point.text}</p>
				</li>
			{/each}
		</ul>
		<p class="more"><a href="/security">How we keep your machines, files and keys safe</a></p>
	</section>

	<section class="try" aria-labelledby="try-title">
		<div>
			<h2 id="try-title">{TRY_IT.title}</h2>
			<p>{TRY_IT.text}</p>
		</div>
		{#if playgroundHref}
			<a class="btn-secondary" href={playgroundHref}>Open the Playground</a>
		{/if}
	</section>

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
		gap: 32px;
		padding: 24px 16px 48px;
		box-sizing: border-box;
		width: 100%;
		max-width: 1100px;
		margin: 0 auto;
	}

	.hero {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 24px;
		align-items: center;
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
		align-items: center;
		gap: 10px 14px;
		margin-top: 20px;
	}

	.aside {
		font-size: 0.88rem;
		color: var(--color-text-lo);
	}

	section > h2,
	.faq h2,
	.guides h2 {
		margin: 0 0 12px;
		font-size: 1.15rem;
	}

	.steps {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.steps li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 12px;
		align-items: start;
	}

	.n {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: var(--color-accent);
		color: var(--color-canvas);
		font-weight: 700;
		font-size: 0.9rem;
	}

	h3 {
		margin: 2px 0 4px;
		font-size: 1rem;
	}

	.steps p,
	.machine p,
	.try p {
		margin: 0;
		line-height: 1.55;
		color: var(--color-text-med);
	}

	.machine ul {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.machine li {
		padding-left: 12px;
		border-left: 2px solid var(--color-border);
	}

	.machine .more {
		margin-top: 14px;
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

	.try h2 {
		margin: 0 0 6px;
		font-size: 1.05rem;
	}

	.try p {
		max-width: 680px;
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
			gap: 48px;
		}

		.hero {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
			gap: 40px;
		}

		.hero h1 {
			font-size: 2.8rem;
		}

		.steps {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 32px;
		}

		.machine ul {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 20px 32px;
		}

		.try {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
			padding: 20px 24px;
		}
	}
</style>
