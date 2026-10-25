<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SHOW_BETA_BAR } from '#lib/config.js';
	import { accountHref, accountIdOf, NAV_ITEMS, type NavItem } from '#lib/navItems.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import { ensureUserLoaded, session } from '#lib/state/session.svelte.js';
	import NavIcon from './NavIcon.svelte';

	const path = $derived(page.url.pathname);
	const isAnonymous = $derived(session.state === 'anonymous');

	async function onTab(item: NavItem) {
		if (session.user === null) await ensureUserLoaded();
		const user = session.user;
		if (item.accountBound && (!user || !user.authenticated)) {
			openAuthDrawer('login');
			return;
		}
		const accountId = accountIdOf(path) ?? user?.accountId ?? '';
		const target = accountHref(accountId, item.segment);
		if (path !== target) await goto(target);
	}
</script>

<nav class="mbn" class:with-beta={SHOW_BETA_BAR} aria-label="Primary">
	{#each NAV_ITEMS as item (item.id)}
		<button
			type="button"
			class="mbn-tab"
			class:active={item.isActive(path)}
			class:locked={item.accountBound && isAnonymous}
			aria-label={item.label}
			aria-current={item.isActive(path) ? 'page' : undefined}
			onclick={() => onTab(item)}
		>
			<NavIcon id={item.id} />
			<span>{item.shortLabel}</span>
		</button>
	{/each}
</nav>

<style>
	.mbn {
		display: flex;
		flex-shrink: 0;
		align-items: stretch;
		background: var(--color-bg-secondary);
		border-top: 1px solid var(--color-border);
		padding-bottom: env(safe-area-inset-bottom);
		position: sticky;
		bottom: 0;
		z-index: 20;
	}

	.mbn.with-beta {
		padding-bottom: calc(22px + env(safe-area-inset-bottom));
	}

	.mbn-tab {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 3px;
		padding: 8px 4px 6px;
		color: var(--color-text-lo);
		font-size: 0.66rem;
		font-weight: 600;
		letter-spacing: 0.02em;
		min-height: 54px;
		min-width: 0;
	}

	.mbn-tab > :global(svg) {
		width: 20px;
		height: 20px;
	}

	.mbn-tab span {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.mbn-tab.active {
		color: var(--color-accent);
	}

	.mbn-tab.locked {
		opacity: 0.7;
	}

	@media (min-width: 768px) {
		.mbn {
			display: none;
		}
	}
</style>
