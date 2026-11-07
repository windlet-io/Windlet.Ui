<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import Header from '#lib/components/Header.svelte';
	import PublicHead from '#lib/components/PublicHead.svelte';
	import PublicHome from '#lib/components/PublicHome.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import type { Menu } from '#lib/apiTypes.js';
	import { BRAND, BRAND_LINE } from '#lib/config.js';
	import { accountHref } from '#lib/navItems.js';
	import { shownMenu, watchPublicMenu } from '#lib/state/publicMenu.js';
	import { ensureUserLoaded, session } from '#lib/state/session.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let heard = $state.raw<Menu | null>(null);
	const shown = $derived(shownMenu(heard, data.menu, data.menuUnavailable));

	const description = `${BRAND} sells GPU workloads by the second: GPU models from a catalogue, each with a price per second, ordered by agents through the BEST protocol.`;
	const dashboardHref = $derived(session.state === 'authenticated' && session.user ? accountHref(session.user.accountId) : null);

	onMount(() => {
		void ensureUserLoaded();
		return data.menuStream ? watchPublicMenu(data.menuStream, (told) => (heard = told), () => invalidate('windlet:public-menu')) : undefined;
	});
</script>

<PublicHead title={BRAND_LINE} {description} siteUrl={data.siteUrl} path={page.url.pathname} />

<div class="public">
	<Header title={BRAND} subtitle="GPU workloads by the second" titleAs="p" />
	<PublicHome bestEndpoint={data.bestEndpoint} {dashboardHref} menu={shown.menu} menuUnavailable={shown.unavailable} />
	<SiteFooter />
</div>

<style>
	.public {
		min-height: calc(100dvh - var(--beta-bar-height, 0px));
		background: var(--color-canvas);
	}
</style>
