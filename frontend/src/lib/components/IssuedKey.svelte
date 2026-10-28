<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { IssuedKey } from '#lib/apiTypes.js';
	import { keyUse } from '#lib/keys.js';
	import CopyLine from './CopyLine.svelte';

	interface Props {
		answer: IssuedKey;
		title: string;
		use: string;
		ondone: () => void;
		children?: Snippet;
	}

	let { answer, title, use, ondone, children }: Props = $props();
</script>

<section class="issued" aria-live="polite">
	<p class="title">{title} <span class="chip warning">Shown once</span></p>
	<p class="once">Copy it now: it is shown this once. From now on the account page shows only its label.</p>
	<CopyLine text={answer.access_token} label="Copy key" />
	<p class="use">{use}</p>
	{@render children?.()}
	<dl class="use-list">
		{#each keyUse(answer) as line (line.label)}
			<div class="use-row">
				<dt>{line.label}</dt>
				<dd><CopyLine text={line.text} /></dd>
			</div>
		{/each}
	</dl>
	<button type="button" class="btn-secondary done" onclick={ondone}>I have copied it</button>
</section>

<style>
	.issued {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 14px;
		margin-bottom: 14px;
		border: 1px solid var(--color-accent);
		border-radius: var(--radius-btn);
		background: var(--color-surface-tint);
		min-width: 0;
	}

	.title {
		margin: 0;
		font-weight: 600;
		color: var(--color-text-hi);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.once,
	.use {
		margin: 0;
		font-size: 0.85rem;
		line-height: 1.5;
		color: var(--color-text-med);
	}

	.use-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin: 0;
		min-width: 0;
	}

	.use-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 4px;
		min-width: 0;
	}

	dt {
		font-size: 0.78rem;
		color: var(--color-text-lo);
	}

	dd {
		margin: 0;
		min-width: 0;
	}

	.done {
		align-self: flex-start;
	}

	@media (min-width: 641px) {
		.use-row {
			grid-template-columns: 90px minmax(0, 1fr);
			align-items: center;
		}
	}
</style>
