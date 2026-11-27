<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Header from '#lib/components/Header.svelte';
	import PublicHead from '#lib/components/PublicHead.svelte';
	import PublicHome from '#lib/components/PublicHome.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import { BRAND } from '#lib/config.js';
	import { LANDING_DESCRIPTION, LANDING_TITLE, landingJsonLd } from '#lib/landing.js';
	import { accountHref } from '#lib/navItems.js';
	import { ensureUserLoaded, session } from '#lib/state/session.svelte.js';
	import { shownAccount } from '#lib/state/workspaces.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const accountId = $derived(session.state === 'authenticated' && session.user ? shownAccount(page.url.pathname) : null);
	const dashboardHref = $derived(accountId ? accountHref(accountId) : null);
	const playgroundHref = $derived(accountId ? accountHref(accountId, 'playground') : null);

	onMount(() => {
		void ensureUserLoaded();
	});
</script>

<PublicHead title={LANDING_TITLE} description={LANDING_DESCRIPTION} siteUrl={data.siteUrl} path={page.url.pathname} jsonLd={landingJsonLd(data.siteUrl)} />

<div class="public">
	<Header title={BRAND} subtitle="Your team's own GPUs" titleAs="p" />
	<PublicHome bestEndpoint={data.bestEndpoint} {dashboardHref} {playgroundHref} />
	<SiteFooter />
</div>

<style>
	.public {
		min-height: calc(100dvh - var(--beta-bar-height, 0px));
		background: var(--color-canvas);
	}
</style>
