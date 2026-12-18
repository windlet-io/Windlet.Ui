<script lang="ts">
	import { onMount } from 'svelte';
	import Notice from '#lib/components/Notice.svelte';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import { ensureUserLoaded, session } from '#lib/state/session.svelte.js';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	onMount(() => void ensureUserLoaded());
</script>

<svelte:head>
	<title>Sign-in not finished</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<Notice title="Sign-in not finished" text={data.words}>
		{#if session.state === 'authenticated'}
			<a class="btn-primary" href="/accounts">Your account</a>
			<a class="btn-secondary" href="/logout">Log out</a>
		{:else}
			<button type="button" class="btn-primary" onclick={() => openAuthDrawer('login')}>Sign in</button>
			<a class="btn-secondary" href="/">Home</a>
		{/if}
	</Notice>
</main>
