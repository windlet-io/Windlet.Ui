<script lang="ts">
	import { consent, decide } from '#lib/consent.svelte.js';
</script>

{#if consent.status === 'undecided'}
	<aside class="cookie" aria-label="Cookie notice">
		<p>Ads and analytics cookies only with your OK: nothing is tracked until you accept. <a href="/cookies">Cookie Policy</a></p>
		<div class="actions">
			<button type="button" class="btn-secondary" onclick={() => decide('rejected')}>Reject</button>
			<button type="button" class="btn-primary" onclick={() => decide('accepted')}>Accept</button>
			<button type="button" class="close" aria-label="Close, no tracking" title="Close, no tracking" onclick={() => decide('rejected')}>×</button>
		</div>
	</aside>
{/if}

<style>
	.cookie {
		position: fixed;
		left: 8px;
		right: 8px;
		bottom: calc(var(--beta-bar-height, 0px) + 8px);
		z-index: 950;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 10px 12px;
		background: var(--color-modal-bg);
		border: 1px solid var(--color-modal-border);
		border-radius: 12px;
		box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
	}

	p {
		margin: 0;
		font-size: 0.82rem;
		line-height: 1.45;
		color: var(--color-text-med);
	}

	a {
		color: var(--color-accent);
		white-space: nowrap;
	}

	.actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.close {
		margin-left: auto;
		width: 32px;
		height: 32px;
		border: 0;
		border-radius: 8px;
		background: transparent;
		color: var(--color-text-lo);
		font-size: 1.25rem;
		line-height: 1;
		cursor: pointer;
	}

	.close:hover {
		background: var(--color-surface-hover);
		color: var(--color-text-hi);
	}

	@media (min-width: 601px) {
		.cookie {
			right: auto;
			left: 16px;
			bottom: calc(var(--beta-bar-height, 0px) + 16px);
			max-width: 360px;
			padding: 12px 14px;
		}
	}

	@media (max-width: 767px) {
		:global(:root:has(.mbn)) .cookie {
			bottom: calc(var(--beta-bar-height, 0px) + 62px + env(safe-area-inset-bottom));
		}
	}
</style>
