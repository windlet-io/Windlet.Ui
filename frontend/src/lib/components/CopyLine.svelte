<script lang="ts">
	import { toast } from 'svelte-5-french-toast';

	let { text, label = 'Copy', block = false, wrap = false }: { text: string; label?: string; block?: boolean; wrap?: boolean } = $props();

	let copied = $state(false);

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch {
			toast.error('Could not copy: select the line and copy it by hand.');
		}
	}
</script>

<div class="copy-line" class:block class:wrap>
	{#if block}<pre class="line">{text}</pre>{:else}<code class="line">{text}</code>{/if}
	<button type="button" class="btn-secondary copy" onclick={copy} aria-label="{label}: {text}">{copied ? 'Copied' : label}</button>
</div>

<style>
	.copy-line {
		display: flex;
		align-items: stretch;
		gap: 8px;
		min-width: 0;
	}

	.line {
		flex: 1;
		min-width: 0;
		overflow-x: auto;
		white-space: nowrap;
		padding: 8px 10px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
		background: var(--color-surface-tint);
		font-size: 0.82rem;
	}

	.block {
		flex-direction: column;
	}

	.block .copy {
		align-self: flex-start;
	}

	.block .line {
		margin: 0;
		font-family: var(--font-mono);
		line-height: 1.5;
		white-space: pre;
	}

	.wrap .line {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.copy {
		flex-shrink: 0;
		padding: 6px 12px;
		font-size: 0.8rem;
	}

	@media (min-width: 641px) {
		.block {
			flex-direction: row;
			align-items: flex-start;
		}
	}
</style>
