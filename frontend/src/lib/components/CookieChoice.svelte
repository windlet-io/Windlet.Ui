<script lang="ts">
	import { consent, decide } from '#lib/consent.svelte.js';

	const said = $derived(
		consent.status === 'accepted'
			? 'You accepted advertising and analytics cookies.'
			: consent.status === 'rejected'
				? 'You rejected advertising and analytics cookies.'
				: 'You have not answered yet, so none are set.'
	);
</script>

{#if consent.status}
	<div class="choice">
		<p>{said}</p>
		<div class="actions">
			{#if consent.status !== 'rejected'}
				<button type="button" class="btn-secondary" onclick={() => decide('rejected')}>Reject advertising and analytics cookies</button>
			{/if}
			{#if consent.status !== 'accepted'}
				<button type="button" class="btn-primary" onclick={() => decide('accepted')}>Accept advertising and analytics cookies</button>
			{/if}
		</div>
	</div>
{/if}

<style>
	.choice {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 12px 14px;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		background: var(--color-surface-subtle);
	}

	p {
		margin: 0;
		color: var(--color-text-hi);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
</style>
