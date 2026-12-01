<script lang="ts">
	import type { Crumb } from '#lib/navItems.js';

	let { crumbs }: { crumbs: Crumb[] } = $props();
</script>

{#if crumbs.length > 1}
	<nav class="breadcrumb" aria-label="Breadcrumb">
		<ol class="inner">
			{#if crumbs.length > 2}<li class="fold" aria-hidden="true">…</li>{/if}
			{#each crumbs as crumb, i (crumb.href)}
				<li class:early={i < crumbs.length - 2}>
					{#if i > 0}<svg class="sep" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>{/if}
					{#if i < crumbs.length - 1}
						<a href={crumb.href}>{crumb.label}</a>
					{:else}
						<span class="current" aria-current="page">{crumb.label}</span>
					{/if}
				</li>
			{/each}
		</ol>
	</nav>
{/if}

<style>
	.breadcrumb {
		width: 100%;
		background: var(--color-bg-secondary);
		border-bottom: 1px solid var(--color-border);
		flex-shrink: 0;
	}

	.inner {
		display: flex;
		align-items: center;
		gap: 2px;
		margin: 0;
		padding: 0 12px;
		min-height: 42px;
		list-style: none;
		box-sizing: border-box;
		font-size: 12px;
		font-weight: 500;
		white-space: nowrap;
	}

	li {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		min-width: 0;
	}

	li.early {
		display: none;
	}

	li:not(:last-child) {
		flex-shrink: 0;
	}

	.fold {
		padding: 5px 4px;
		color: var(--color-text-muted);
	}

	li:last-child {
		flex: 1 1 auto;
		overflow: hidden;
	}

	.sep {
		flex-shrink: 0;
		color: var(--color-text-muted);
	}

	a {
		padding: 5px 8px;
		color: var(--color-text-muted);
		border-radius: var(--radius-btn);
	}

	a:hover {
		background: var(--color-surface-hover);
		color: var(--color-text-primary);
	}

	.current {
		padding: 5px 8px;
		color: var(--color-text-primary);
		overflow: hidden;
		text-overflow: ellipsis;
	}

	@media (min-width: 641px) {
		.inner {
			padding: 0 20px;
			font-size: 13px;
		}

		li.early {
			display: inline-flex;
		}

		.fold {
			display: none;
		}
	}
</style>
