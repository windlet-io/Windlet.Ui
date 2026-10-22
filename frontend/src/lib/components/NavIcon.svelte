<script lang="ts">
	import type { NavId } from '#lib/navItems.js';

	let { id }: { id: NavId } = $props();
</script>

{#if id === 'host'}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h4v4H7zM14 10h3M14 14h3M6 18v2M18 18v2" />
	</svg>
{:else if id === 'client'}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M4 7h16l-1.5 9.5a2 2 0 0 1-2 1.5h-9a2 2 0 0 1-2-1.5z" /><path d="M9 7V5a3 3 0 0 1 6 0v2" />
	</svg>
{:else}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<circle cx="8" cy="15" r="4" /><path d="M10.8 12.2 20 3M15 8l3 3M18 5l2 2" />
	</svg>
{/if}
