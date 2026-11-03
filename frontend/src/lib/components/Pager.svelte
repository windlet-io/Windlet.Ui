<script lang="ts">
	import type { Paged } from '#lib/paging.js';

	let { shown, label, onpage }: { shown: Paged<unknown>; label: string; onpage: (page: number) => void } = $props();
</script>

{#if shown.pages > 1}
	<nav class="pager" aria-label={label}>
		<span class="muted num">{shown.first}–{shown.last} of {shown.total}</span>
		<button type="button" class="btn-secondary" disabled={shown.previous === null} onclick={() => shown.previous && onpage(shown.previous)}>Previous</button>
		<span class="num" aria-current="page">Page {shown.page} of {shown.pages}</span>
		<button type="button" class="btn-secondary" disabled={shown.next === null} onclick={() => shown.next && onpage(shown.next)}>Next</button>
	</nav>
{/if}

<style>
	.pager {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 8px 12px;
		margin-top: 12px;
		font-size: 0.82rem;
	}

	.pager .muted {
		margin-right: auto;
	}

	.pager button {
		padding: 5px 10px;
		font-size: 0.78rem;
	}
</style>
