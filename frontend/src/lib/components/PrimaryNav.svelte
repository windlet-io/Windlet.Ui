<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { accountHref, isActiveIn, navItemsOf, primaryNavOf, VISITOR_LINKS, type NavItem } from '#lib/navItems.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import { ensureUserLoaded, session } from '#lib/state/session.svelte.js';
	import { inWorkspace, shownAccount } from '#lib/state/workspaces.svelte.js';
	import NavIcon from './NavIcon.svelte';

	const path = $derived(page.url.pathname);
	const from = $derived(page.url.searchParams.get('from'));
	const accountId = $derived(shownAccount(path));
	const isAnonymous = $derived(session.state === 'anonymous');
	const shown = $derived(primaryNavOf(path, session.state));

	async function onItemClick(e: MouseEvent, item: NavItem) {
		if (item.accountBound && isAnonymous) {
			e.preventDefault();
			openAuthDrawer('login');
			return;
		}
		if (!accountId) {
			e.preventDefault();
			await ensureUserLoaded();
			if (session.state !== 'authenticated' || !session.user) openAuthDrawer('login');
			else await goto(accountHref(shownAccount(path), item.segment));
		}
	}
</script>

<nav class="pnav" aria-label="Primary">
	{#if shown === 'visitor'}
		{#each VISITOR_LINKS as link (link.href)}
			<a class="pnav-item" class:active={path === link.href || path.startsWith(`${link.href}/`)} href={link.href} aria-current={path === link.href ? 'page' : undefined}>
				<span class="pnav-label visitor">{link.label}</span>
			</a>
		{/each}
		<button type="button" class="pnav-item signin" onclick={() => openAuthDrawer('login')}>Sign in</button>
	{:else if shown === 'account'}
	{#each navItemsOf(inWorkspace(path)) as item (item.id)}
		<a
			class="pnav-item"
			class:active={isActiveIn(item, path, from)}
			class:locked={item.accountBound && isAnonymous}
			href={accountId && !isAnonymous ? accountHref(accountId, item.segment) : '/'}
			title={item.label}
			aria-label={item.label}
			aria-current={isActiveIn(item, path, from) ? 'page' : undefined}
			onclick={(e) => onItemClick(e, item)}
		>
			<NavIcon id={item.id} />
			<span class="pnav-label">{item.label}</span>
			{#if item.accountBound && isAnonymous}
				<span class="pnav-lock" aria-hidden="true">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
						<rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
					</svg>
				</span>
			{/if}
		</a>
	{/each}
	{/if}
</nav>

<style>
	.pnav {
		display: none;
	}

	@media (min-width: 768px) {
		.pnav {
			display: flex;
			align-items: center;
			gap: 4px;
		}

		.pnav-item {
			position: relative;
			display: flex;
			align-items: center;
			gap: 8px;
			height: 36px;
			padding: 0 12px;
			border-radius: var(--radius-btn);
			color: var(--color-text-lo);
			font-size: 0.85rem;
			font-weight: 600;
			transition: background 0.15s ease, color 0.15s ease;
		}

		.pnav-item > :global(svg) {
			width: 18px;
			height: 18px;
		}

		.pnav-item:hover,
		.pnav-item:focus-visible {
			background: var(--color-surface-hover);
			color: var(--color-text-hi);
		}

		.pnav-item.active {
			background: var(--color-row-active-bg);
			color: var(--color-accent);
		}

		.pnav-item.locked {
			opacity: 0.85;
		}

		.pnav-lock {
			display: inline-flex;
			width: 12px;
			height: 12px;
			color: var(--color-text-lo);
		}

		.pnav-lock svg {
			width: 12px;
			height: 12px;
		}
	}

	@media (min-width: 768px) {
		.pnav-item.signin {
			border: 1px solid var(--color-border);
			background: none;
			cursor: pointer;
			font: inherit;
			font-size: 0.85rem;
			font-weight: 600;
		}
	}

	@container header (max-width: 1023px) {
		.pnav-label:not(.visitor) {
			display: none;
		}
	}
</style>
