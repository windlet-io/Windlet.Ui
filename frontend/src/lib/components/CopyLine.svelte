<script lang="ts">
	import { toast } from 'svelte-5-french-toast';

	let { text, label = 'Copy' }: { text: string; label?: string } = $props();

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

<div class="copy-line">
	<code class="line">{text}</code>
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

	.copy {
		flex-shrink: 0;
		padding: 6px 12px;
		font-size: 0.8rem;
	}
</style>
