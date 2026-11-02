<script lang="ts">
	let { inline = false }: { inline?: boolean } = $props();
</script>

<svg class="grip" class:inline viewBox="0 0 8 14" aria-hidden="true">
	{#each [2, 7, 12] as y (y)}
		<circle cx="2" cy={y} r="1.25" />
		<circle cx="6" cy={y} r="1.25" />
	{/each}
</svg>

<style>
	/* The six dots that say an offer can be picked up. */
	.grip {
		position: absolute;
		top: 8px;
		right: 6px;
		width: 8px;
		height: 14px;
		margin: 0;
		fill: var(--color-text-lo);
		pointer-events: none;
	}

	.grip.inline {
		position: static;
		display: inline-block;
		vertical-align: -2px;
		margin-right: 6px;
	}
</style>
