<script lang="ts">
	import { accountHref } from '#lib/navItems.js';

	let { home }: { home: string } = $props();
</script>

<div class="not-in" role="note">
	<h2>This workspace is not open to you</h2>
	<p>It was closed, you were taken out of it, or you were never invited. Your own account and the workspaces you are in are as you left them.</p>
	<div class="actions">
		<a class="btn-primary" href={accountHref(home)}>Your account</a>
		<a class="btn-secondary" href={accountHref(home, 'workspaces')}>Your workspaces</a>
	</div>
</div>

<style>
	.not-in {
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
