<script lang="ts">
	import { goto } from '$app/navigation';
	import { blocks, type Inline } from '#lib/console/markdown.js';

	let { text = '' }: { text?: string } = $props();

	const parsed = $derived(blocks(text));
	const external = (href: string) => !href.startsWith('/');

	function follow(e: MouseEvent, href: string) {
		if (external(href) || e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		void goto(href);
	}
</script>

{#snippet parts(list: Inline[])}
	{#each list as part, i (i)}{#if part.kind === 'strong'}<strong>{part.text}</strong>{:else if part.kind === 'code'}<code>{part.text}</code>{:else if part.kind === 'link'}<a href={part.href} target={external(part.href) ? '_blank' : undefined} rel={external(part.href) ? 'noopener noreferrer' : undefined} onclick={(e) => follow(e, part.href)}>{part.text}</a>{:else}{part.text}{/if}{/each}
{/snippet}

{#each parsed as block, i (i)}
	{#if block.kind === 'pre'}
		<pre>{block.text}</pre>
	{:else if block.kind === 'p'}
		<p>{@render parts(block.parts)}</p>
	{:else}
		<svelte:element this={block.kind}>
			{#each block.items as item, j (j)}
				<li>{@render parts(item)}</li>
			{/each}
		</svelte:element>
	{/if}
{/each}

<style>
	p,
	ul,
	ol {
		margin: 0 0 8px;
	}

	ul,
	ol {
		padding-left: 20px;
	}

	li + li {
		margin-top: 2px;
	}

	code {
		font-family: var(--font-mono);
		font-size: 0.9em;
		background: var(--color-surface-subtle);
		padding: 0 4px;
		border-radius: 4px;
	}

	pre {
		margin: 0 0 8px;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		font-family: var(--font-mono);
		font-size: 0.85em;
		background: var(--color-surface-subtle);
		padding: 8px 10px;
		border-radius: var(--radius-btn);
	}

	a {
		color: var(--color-accent);
	}
</style>
