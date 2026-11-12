<script lang="ts">
	import type { Section } from '#lib/docs.js';
	import CopyLine from './CopyLine.svelte';

	let { title, lead, sections }: { title: string; lead: string; sections: Section[] } = $props();
</script>

<main class="doc">
	<h1>{title}</h1>
	<p class="lead">{lead}</p>
	{#each sections as section (section.heading)}
		<section>
			<h2>{section.heading}</h2>
			{#each section.blocks as block, i (i)}
				{#if block.kind === 'p'}
					<p>{block.text}</p>
				{:else if block.kind === 'list'}
					<ul>
						{#each block.items as item (item)}<li>{item}</li>{/each}
					</ul>
				{:else if block.kind === 'steps'}
					<ol>
						{#each block.items as item (item)}<li>{item}</li>{/each}
					</ol>
				{:else if block.kind === 'code'}
					<div class="code">
						{#if block.note}<span class="note">{block.note}</span>{/if}
						<CopyLine text={block.text} />
					</div>
				{:else if block.kind === 'links'}
					<ul class="links">
						{#each block.items as link (link.href)}<li><a href={link.href}>{link.label}</a></li>{/each}
					</ul>
				{/if}
			{/each}
		</section>
	{/each}
</main>

<style>
	.doc {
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
		line-height: 1.2;
		letter-spacing: -0.02em;
	}

	.lead {
		font-size: 1.02rem;
		color: var(--color-text-med);
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 10px;
		min-width: 0;
		margin-top: 12px;
	}

	h2 {
		margin: 0;
		font-size: 1.1rem;
		color: var(--color-text-hi);
	}

	p,
	li {
		margin: 0;
		line-height: 1.6;
		color: var(--color-text-med);
	}

	ul,
	ol {
		margin: 0;
		padding-left: 22px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.code {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.code :global(.line) {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.note {
		font-size: 0.82rem;
		color: var(--color-text-lo);
	}

	.links {
		list-style: none;
		padding: 0;
	}

	@media (min-width: 769px) {
		.doc {
			padding: 40px 24px 64px;
		}

		h1 {
			font-size: 2.2rem;
		}
	}
</style>
