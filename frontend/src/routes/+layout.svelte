<script lang="ts">
	import '@fontsource/inter/400.css';
	import '@fontsource/inter/600.css';
	import '@fontsource/inter/700.css';
	import '@fontsource/jetbrains-mono/400.css';
	import '@fontsource/jetbrains-mono/600.css';
	import 'layerchart/core.css';
	import { onMount, type Snippet } from 'svelte';
	import { Toaster } from 'svelte-5-french-toast';
	import AuthDrawer from '$lib/components/AuthDrawer.svelte';
	import ConnectivityBanner from '$lib/components/ConnectivityBanner.svelte';
	import SessionExpiredBanner from '$lib/components/SessionExpiredBanner.svelte';
	import { BRAND } from '$lib/config';
	import { initTheme } from '$lib/state/theme.svelte';

	let { children }: { children: Snippet } = $props();

	onMount(() => initTheme());
</script>

<svelte:head>
	<title>{BRAND}</title>
</svelte:head>

<ConnectivityBanner />
<SessionExpiredBanner />
{@render children()}
<AuthDrawer />
<Toaster position="bottom-right" />
