<script lang="ts">
	import '@fontsource/inter/400.css';
	import '@fontsource/inter/600.css';
	import '@fontsource/inter/700.css';
	import '@fontsource/jetbrains-mono/400.css';
	import '@fontsource/jetbrains-mono/600.css';
	import { onMount, type Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { Toaster } from 'svelte-5-french-toast';
	import AuthDrawer from '#lib/components/AuthDrawer.svelte';
	import { isNewPage, layoutReportsSignUp, noteNavigation, referrerFor, reportPageView, reportSignUp, signedUpMarked } from '#lib/analytics.js';
	import BetaBar from '#lib/components/BetaBar.svelte';
	import ConnectivityBanner from '#lib/components/ConnectivityBanner.svelte';
	import ConsolePanel from '#lib/components/ConsolePanel.svelte';
	import CookieBanner from '#lib/components/CookieBanner.svelte';
	import GtmLoader from '#lib/components/GtmLoader.svelte';
	import SessionExpiredBanner from '#lib/components/SessionExpiredBanner.svelte';
	import SupportDrawer from '#lib/components/SupportDrawer.svelte';
	import { SHOW_BETA_BAR } from '#lib/config.js';
	import { consent, loadConsent } from '#lib/consent.svelte.js';
	import { consoleView } from '#lib/state/console.svelte.js';
	import { ensureUserLoaded, session } from '#lib/state/session.svelte.js';
	import { loadWorkspaces, rememberShown, shownAccount, workspaces } from '#lib/state/workspaces.svelte.js';
	import { initTheme } from '#lib/state/theme.svelte.js';
	import { recordAction } from '#lib/support.js';

	let { children }: { children: Snippet } = $props();

	onMount(() => {
		initTheme();
		loadConsent();
		if (page.route.id) recordAction(`opened ${page.route.id}`);
		if (signedUpMarked() && layoutReportsSignUp(page.route.id))
			void ensureUserLoaded().then(() => {
				if (session.user?.authenticated) reportSignUp(session.user.email, consent.status === 'accepted');
			});
	});

	$effect(() => {
		const own = session.state === 'authenticated' ? session.user?.accountId : null;
		if (own && !workspaces.loaded) void loadWorkspaces(own);
	});

	$effect(() => rememberShown(page.url.pathname));

	afterNavigate(({ from, to, type }) => {
		if (type !== 'enter' && to?.route.id) recordAction(`opened ${to.route.id}`);
		if (!to || !isNewPage(type, from?.url, to.url)) return;
		noteNavigation(from?.url);
		reportPageView({ id: to.route.id, status: page.status, params: to.params ?? {}, url: to.url }, document.title, consent.status === 'accepted', referrerFor(document.referrer));
	});
</script>

<ConnectivityBanner />
<SessionExpiredBanner />
{#if consoleView.open && session.state === 'authenticated' && session.user}
	<ConsolePanel accountId={shownAccount(page.url.pathname)} />
{/if}
<div class="site">
	{@render children()}
</div>
<AuthDrawer />
<SupportDrawer />
<GtmLoader />
<CookieBanner />
<Toaster position="bottom-right" />

{#if SHOW_BETA_BAR}
	<BetaBar />
{/if}

<style>
	.site {
		box-sizing: border-box;
		width: calc(100% - var(--console-left, 0px) - var(--console-right, 0px));
		margin-left: var(--console-left, 0px);
		padding-bottom: var(--console-bottom, 0px);
	}
</style>
