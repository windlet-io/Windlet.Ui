<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import DocsArticle from '#lib/components/DocsArticle.svelte';
	import Header from '#lib/components/Header.svelte';
	import PublicHead from '#lib/components/PublicHead.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import { DOCS_PATH, guideHref } from '#lib/docs.js';
	import { ensureUserLoaded } from '#lib/state/session.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const breadcrumb = $derived([
		{ href: DOCS_PATH, label: 'Docs' },
		{ href: guideHref(data.guide.slug), label: data.guide.title }
	]);

	onMount(() => {
		void ensureUserLoaded();
	});
</script>

<PublicHead title={data.guide.headTitle} description={data.guide.description} siteUrl={data.siteUrl} path={page.url.pathname} />

<div class="public">
	<Header title="Docs" {breadcrumb} titleAs="p" />
	<DocsArticle title={data.guide.title} lead={data.guide.lead} sections={data.guide.sections} />
	<SiteFooter />
</div>

<style>
	.public {
		min-height: calc(100dvh - var(--beta-bar-height, 0px));
		background: var(--color-canvas);
	}
</style>
