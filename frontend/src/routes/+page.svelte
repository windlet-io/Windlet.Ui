<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import AgentLanding from '#lib/components/AgentLanding.svelte';
	import Header from '#lib/components/Header.svelte';
	import PublicHead from '#lib/components/PublicHead.svelte';
	import { BRAND, BRAND_LINE } from '#lib/config.js';
	import { ensureUserLoaded, session } from '#lib/state/session.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const description = `${BRAND} is GPU rental for AI agents on the BEST protocol: hosts put a machine with a graphics card in and earn, clients order compute by size and pay by the second.`;
	const dashboardHref = $derived(session.state === 'authenticated' && session.user ? `/tenants/${session.user.userId}/host` : null);

	onMount(() => {
		void ensureUserLoaded();
	});
</script>

<PublicHead title={BRAND_LINE} {description} siteUrl={data.siteUrl} path={page.url.pathname} />

<div class="public">
	<Header title={BRAND} subtitle="GPU rental for agents" titleAs="p" />
	<AgentLanding bestEndpoint={data.bestEndpoint} {dashboardHref} />
</div>

<style>
	.public {
		min-height: 100dvh;
		background: var(--color-canvas);
	}
</style>
