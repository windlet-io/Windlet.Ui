<script lang="ts">
	import { onMount } from 'svelte';
	import { PAGE_SIZES, pagerShown, type Paged } from '#lib/paging.js';
	import type { Paging } from '#lib/state/paging.svelte.js';

	let { shown, paging, label }: { shown: Paged<unknown>; paging: Paging; label: string } = $props();

	onMount(() => paging.restore());

	$effect(() => {
		if (paging.page !== shown.page) paging.page = shown.page;
	});
</script>

{#if pagerShown(shown.total)}
	<nav class="pager" aria-label={label}>
		<span class="muted num">{shown.first}–{shown.last} of {shown.total}</span>
		<label class="size">
			<span class="muted">Rows</span>
			<select aria-label="Rows a page" value={String(paging.size)} onchange={(e) => paging.choose(Number(e.currentTarget.value))}>
				{#each PAGE_SIZES as size (size)}<option value={String(size)}>{size}</option>{/each}
			</select>
		</label>
		<button type="button" class="btn-secondary" disabled={shown.previous === null} onclick={() => shown.previous && (paging.page = shown.previous)}>Previous</button>
		<span class="num" aria-current="page">Page {shown.page} of {shown.pages}</span>
		<button type="button" class="btn-secondary" disabled={shown.next === null} onclick={() => shown.next && (paging.page = shown.next)}>Next</button>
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

	.pager .muted.num {
		margin-right: auto;
	}

	.size {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.size select {
		padding: 4px 6px;
		font: inherit;
		color: var(--color-text-hi);
		background: var(--color-bg-secondary);
		border: 1px solid var(--color-border);
		border-radius: 6px;
	}

	.pager button {
		padding: 5px 10px;
		font-size: 0.78rem;
	}
</style>
