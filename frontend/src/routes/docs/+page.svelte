<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Header from '#lib/components/Header.svelte';
	import PublicHead from '#lib/components/PublicHead.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import { BRAND } from '#lib/config.js';
	import { DOCS_DESCRIPTION, DOCS_HEAD_TITLE, DOCS_TITLE, GUIDE_INDEX, guideHref } from '#lib/docs.js';
	import { ensureUserLoaded } from '#lib/state/session.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	onMount(() => {
		void ensureUserLoaded();
	});
</script>

<PublicHead title={DOCS_HEAD_TITLE} description={DOCS_DESCRIPTION} siteUrl={data.siteUrl} path={page.url.pathname} />

<div class="public">
	<Header title="Docs" subtitle={BRAND} titleAs="p" />
	<main class="docs">
		<h1>{DOCS_TITLE}</h1>
		<p class="lead">{DOCS_DESCRIPTION}</p>
		<ul class="guides">
			{#each GUIDE_INDEX as guide (guide.slug)}
				<li>
					<a href={guideHref(guide.slug)}>{guide.title}</a>
					<p>{guide.description}</p>
				</li>
			{/each}
		</ul>
	</main>
	<SiteFooter />
</div>

<style>
	.public {
		min-height: calc(100dvh - var(--beta-bar-height, 0px));
		background: var(--color-canvas);
	}

	.docs {
		box-sizing: border-box;
		width: 100%;
		max-width: 760px;
		margin: 0 auto;
		padding: 24px 16px 48px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}

	h1 {
		margin: 8px 0 0;
		font-size: 1.8rem;
		letter-spacing: -0.02em;
	}

	.lead,
	.guides p {
		margin: 0;
		line-height: 1.6;
		color: var(--color-text-med);
	}

	.guides {
		list-style: none;
		margin: 8px 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}

	.guides li {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 14px 0;
		border-top: 1px solid var(--color-border);
	}

	.guides li:last-child {
		border-bottom: 1px solid var(--color-border);
	}

	.guides a {
		font-weight: 600;
		font-size: 1.05rem;
	}

	@media (min-width: 769px) {
		.docs {
			padding: 40px 24px 64px;
		}

		h1 {
			font-size: 2.2rem;
		}
	}
</style>
