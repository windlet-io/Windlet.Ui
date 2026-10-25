<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { BRAND } from '#lib/config.js';
	import { ensureUserLoaded } from '#lib/state/session.svelte.js';
	import Header from './Header.svelte';

	interface Props {
		title: string;
		children: Snippet;
	}

	let { title, children }: Props = $props();

	onMount(() => {
		void ensureUserLoaded();
	});
</script>

<svelte:head>
	<title>{title} · {BRAND}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="public">
	<Header {title} subtitle={BRAND} />
	<main class="notice">
		{@render children()}
	</main>
</div>

<style>
	.public {
		min-height: calc(100dvh - var(--beta-bar-height, 0px));
		background: var(--color-canvas);
	}

	.notice {
		box-sizing: border-box;
		width: 100%;
		max-width: 640px;
		margin: 0 auto;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}

	.notice :global(p) {
		margin: 0;
		font-size: 0.9rem;
		line-height: 1.55;
		color: var(--color-text-med);
	}

	@media (min-width: 641px) {
		.notice {
			padding: 24px 32px;
		}
	}
</style>
