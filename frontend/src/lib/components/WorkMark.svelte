<script lang="ts">
	let { work }: { work: string | null } = $props();
</script>

{#if work}<span class="status-dot success live" role="img" title={work} aria-label={work}></span>{/if}
