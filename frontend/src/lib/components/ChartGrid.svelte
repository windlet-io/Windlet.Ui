<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="charts">{@render children()}</div>

<style>
	.charts {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 18px;
	}

	@media (min-width: 900px) {
		.charts {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
