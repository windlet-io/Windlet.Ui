<script lang="ts">
	import { browser } from '$app/env';
	import DOMPurify from 'dompurify';
	import { renderResults, RESULTS_IMAGES_MOST } from '#lib/results.js';

	interface Props {
		markdown: string;
		imageOf: (file: string) => Promise<string | null>;
	}

	let { markdown, imageOf }: Props = $props();

	let body = $state<HTMLDivElement | null>(null);

	const html = $derived(browser ? renderResults(markdown, DOMPurify) : '');

	$effect(() => {
		if (!body || !html) return;
		const urls: string[] = [];
		let gone = false;
		const images = [...body.querySelectorAll<HTMLImageElement>('img[data-output-path]')];
		images.forEach((img, i) => {
			const file = img.dataset.outputPath ?? '';
			if (i >= RESULTS_IMAGES_MOST) return img.replaceWith(document.createTextNode(img.alt));
			void imageOf(file).then((url) => {
				if (url === null) return img.isConnected && img.replaceWith(document.createTextNode(img.alt));
				if (gone) return URL.revokeObjectURL(url);
				urls.push(url);
				img.src = url;
			});
		});
		return () => {
			gone = true;
			urls.forEach((u) => URL.revokeObjectURL(u));
		};
	});
</script>

<div class="results" bind:this={body}>{@html html}</div>

<style>
	.results {
		overflow-wrap: anywhere;
		line-height: 1.55;
		font-size: 0.9rem;
	}

	.results :global(:first-child) {
		margin-top: 0;
	}

	.results :global(:last-child) {
		margin-bottom: 0;
	}

	.results :global(h1),
	.results :global(h2),
	.results :global(h3),
	.results :global(h4) {
		margin: 1.1em 0 0.4em;
		line-height: 1.3;
		color: var(--color-text-hi);
	}

	.results :global(h1) {
		font-size: 1.25rem;
	}

	.results :global(h2) {
		font-size: 1.1rem;
	}

	.results :global(h3),
	.results :global(h4) {
		font-size: 0.95rem;
	}

	.results :global(p),
	.results :global(ul),
	.results :global(ol),
	.results :global(pre),
	.results :global(blockquote),
	.results :global(table) {
		margin: 0 0 0.8em;
	}

	.results :global(code) {
		font-family: var(--font-mono, monospace);
		font-size: 0.85em;
		background: var(--color-surface-subtle);
		padding: 1px 4px;
		border-radius: 4px;
	}

	.results :global(pre) {
		overflow-x: auto;
		padding: 10px 12px;
		background: var(--color-surface-subtle);
		border-radius: 6px;
	}

	.results :global(pre code) {
		padding: 0;
		background: none;
	}

	.results :global(blockquote) {
		padding-left: 12px;
		border-left: 3px solid var(--color-border);
		color: var(--color-text-lo);
	}

	.results :global(table) {
		display: block;
		overflow-x: auto;
		border-collapse: collapse;
	}

	.results :global(th),
	.results :global(td) {
		padding: 6px 10px;
		border: 1px solid var(--color-border);
		text-align: left;
		overflow-wrap: normal;
	}

	.results :global(img) {
		display: block;
		max-width: 100%;
		height: auto;
		border-radius: 6px;
	}

	.results :global(img:not([src])) {
		display: none;
	}

	.results :global(a) {
		color: var(--color-accent);
	}
</style>
