<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, text, children }: { title: string; text: string; children: Snippet } = $props();
</script>

<div class="notice" role="note">
	<h2>{title}</h2>
	<p>{text}</p>
	<div class="actions">
		{@render children()}
	</div>
</div>

<style>
	.notice {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		max-width: 440px;
		margin: 0 auto;
		padding: 40px 16px 8px;
		text-align: center;
	}

	h2 {
		margin: 0;
		font-size: 1.05rem;
	}

	p {
		margin: 0;
		font-size: 0.9rem;
		color: var(--color-text-med);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
		margin-top: 6px;
	}
</style>
