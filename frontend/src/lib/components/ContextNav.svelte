<script lang="ts">
	import { page } from '$app/state';
	import { backLinkOf, SURFACE_PILLS, surfaceOf } from '#lib/navItems.js';

	const path = $derived(page.url.pathname.replace(/\/$/, ''));
	const root = $derived(path.match(/^\/tenants\/[^/]+/)?.[0] ?? '');
	const surface = $derived(surfaceOf(path));
	const back = $derived(backLinkOf(path));
	const pills = $derived(surface ? SURFACE_PILLS[surface].map((p) => ({ ...p, href: `${root}/${p.segment}` })) : []);
</script>

{#if back || pills.length > 0}
	<nav class="context-nav" aria-label="Section navigation">
		<div class="inner">
			{#if back}
				<a class="back" href={back.href}>
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<polyline points="15 18 9 12 15 6" />
					</svg>
					{back.label}
				</a>
				{#if pills.length > 0}<span class="sep" aria-hidden="true"></span>{/if}
			{/if}
			{#each pills as pill (pill.href)}
				<a class="pill" class:active={path === pill.href} href={pill.href} aria-current={path === pill.href ? 'page' : undefined}>{pill.label}</a>
			{/each}
		</div>
	</nav>
{/if}

<style>
	.context-nav {
		width: 100%;
		background: var(--color-bg-secondary);
		border-bottom: 1px solid var(--color-border);
		overflow-x: auto;
		scrollbar-width: none;
		flex-shrink: 0;
	}

	.context-nav::-webkit-scrollbar {
		display: none;
	}

	.inner {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 0 12px;
		min-height: 42px;
		width: max-content;
		min-width: 100%;
		box-sizing: border-box;
	}

	.back {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 5px 8px;
		font-size: 12px;
		font-weight: 500;
		color: var(--color-text-muted);
		border-radius: var(--radius-btn);
		white-space: nowrap;
	}

	.back:hover {
		background: var(--color-surface-hover);
		color: var(--color-text-primary);
	}

	.sep {
		width: 1px;
		height: 18px;
		background: var(--color-border);
		margin: 0 4px;
		flex-shrink: 0;
	}

	.pill {
		padding: 5px 12px;
		font-size: 12px;
		font-weight: 500;
		color: var(--color-text-muted);
		border-radius: 999px;
		white-space: nowrap;
		border: 1px solid transparent;
	}

	.pill:hover {
		background: var(--color-surface-hover);
		color: var(--color-text-primary);
	}

	.pill.active {
		background: var(--color-row-active-bg);
		color: var(--color-accent);
		border-color: var(--color-row-active-border);
	}

	@media (min-width: 641px) {
		.inner {
			padding: 0 20px;
		}

		.pill,
		.back {
			font-size: 13px;
		}
	}
</style>
