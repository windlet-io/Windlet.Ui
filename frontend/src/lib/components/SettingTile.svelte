<script lang="ts">
	import type { Snippet } from 'svelte';
	import InfoToggle from '#lib/components/InfoToggle.svelte';

	interface Props {
		title: string;
		target?: string;
		about?: (string | null)[];
		side?: Snippet;
		children: Snippet;
	}

	let { title, target, about = [], side, children }: Props = $props();

	const id = $props.id();
	let shown = $state(false);
	const lines = $derived(about.filter((line): line is string => !!line));
</script>

<div class="tile" role={target ? undefined : 'group'} aria-labelledby={target ? undefined : `${id}-title`}>
	<div class="head">
		{#if target}
			<label class="title" for={target}>{title}</label>
		{:else}
			<span class="title" id={`${id}-title`}>{title}</span>
		{/if}
		{#if lines.length > 0}
			<InfoToggle {shown} controls={`${id}-about`} label={shown ? `Hide about ${title}` : `About ${title}`} ontoggle={() => (shown = !shown)} />
		{/if}
		{#if side}<span class="side">{@render side()}</span>{/if}
	</div>
	{#if lines.length > 0}
		<div class="about" id={`${id}-about`} hidden={!shown}>
			{#each lines as line, i (i)}<p>{line}</p>{/each}
		</div>
	{/if}
	<div class="control">{@render children()}</div>
</div>

<style>
	.tile {
		display: flex;
		flex-direction: column;
		min-width: 0;
		padding: 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
	}

	.head {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-bottom: 6px;
	}

	.title {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.side {
		margin-left: auto;
		font-family: var(--font-mono);
		font-size: 0.85rem;
		color: var(--color-text-med);
	}

	.about {
		margin: 0 0 8px;
		font-size: 0.8rem;
		line-height: 1.4;
		color: var(--color-text-lo);
		overflow-wrap: anywhere;
	}

	.about p {
		margin: 0 0 4px;
	}

	.about[hidden] {
		display: none;
	}

	.control {
		margin-top: auto;
		min-width: 0;
	}
</style>
