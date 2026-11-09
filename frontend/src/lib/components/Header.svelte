<script lang="ts">
	import { page } from '$app/state';
	import { BRAND } from '#lib/config.js';
	import { spaceSwitchOf, type Crumb } from '#lib/navItems.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import { consoleView } from '#lib/state/console.svelte.js';
	import { ensureUserLoaded, session } from '#lib/state/session.svelte.js';
	import { openSupport, support } from '#lib/state/support.svelte.js';
	import { theme, toggleTheme } from '#lib/state/theme.svelte.js';
	import { shownAccount } from '#lib/state/workspaces.svelte.js';
	import CashBalance from './CashBalance.svelte';
	import PrimaryNav from './PrimaryNav.svelte';
	import UserMenu from './UserMenu.svelte';
	import WorkspaceSwitcher from './WorkspaceSwitcher.svelte';

	interface Props {
		title?: string;
		subtitle?: string;
		breadcrumb?: Crumb[];
		titleAs?: 'h1' | 'p';
	}

	let { title = BRAND, subtitle = '', breadcrumb = [], titleAs = 'h1' }: Props = $props();

	const toSpace = $derived(session.state === 'authenticated' && session.user ? spaceSwitchOf(page.url.pathname, shownAccount(page.url.pathname)) : null);
	const consoleOpen = $derived(session.state === 'authenticated' && consoleView.open);

	async function onConsoleClick() {
		await ensureUserLoaded();
		if (session.state === 'authenticated') consoleView.open = !consoleView.open;
		else openAuthDrawer('login');
	}
</script>

<header class="header">
	<div class="header-content">
		<div class="zone-left">
			<a class="logo" href="/" aria-label="{BRAND} home">
				<img src="/assets/logo.svg" alt="" width="28" height="28" />
			</a>
			<div class="title-block">
				<svelte:element this={titleAs} class="title">{title}</svelte:element>
				{#if breadcrumb.length > 1}
					<nav class="breadcrumb" aria-label="Breadcrumb">
						{#each breadcrumb as crumb, i (crumb.href)}
							{#if i > 0}<span class="sep" aria-hidden="true">/</span>{/if}
							{#if i < breadcrumb.length - 1}
								<a href={crumb.href}>{crumb.label}</a>
							{:else}
								<span class="current" aria-current="page">{crumb.label}</span>
							{/if}
						{/each}
					</nav>
				{:else if subtitle}
					<div class="subtitle">{subtitle}</div>
				{/if}
			</div>
		</div>

		<PrimaryNav />

		<div class="zone-right">
			{#if session.mockMode}
				<span class="chip warning" title="MOCK_MODE: fixtures and a scripted live run, no backend">Mock</span>
			{/if}
			{#if session.state === 'authenticated' && session.user}
				<div class="wide-only"><WorkspaceSwitcher /></div>
				<CashBalance accountId={shownAccount(page.url.pathname)} />
			{/if}
			{#if toSpace}
				<a class="space-switch" href={toSpace.href}>{toSpace.label}</a>
			{/if}
			<button
				type="button"
				class="icon-round console"
				class:on={consoleOpen}
				class:locked={session.state === 'anonymous'}
				title={session.state === 'anonymous' ? 'Sign in to use the Console' : 'Console'}
				aria-label={session.state === 'anonymous' ? 'Sign in to use the Console' : 'Console'}
				aria-pressed={consoleOpen}
				onclick={onConsoleClick}
			>
				<span aria-hidden="true">&gt;_</span>
				{#if session.state === 'anonymous'}
					<span class="console-lock" aria-hidden="true">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
							<rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
						</svg>
					</span>
				{/if}
			</button>
			<button type="button" class="icon-round support" title="Talk to {BRAND}" aria-label={support.unread ? `Talk to ${BRAND}: an answer is waiting` : `Talk to ${BRAND}`} onclick={openSupport}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 12a8 8 0 0 1-8 8H4l2.2-3.1A8 8 0 1 1 21 12z" />
				</svg>
				{#if support.unread}<span class="dot" aria-hidden="true"></span>{/if}
			</button>
			<button
				type="button"
				class="icon-round"
				title={theme.current === 'dark' ? 'Switch to light' : 'Switch to dark'}
				aria-label={theme.current === 'dark' ? 'Switch to light' : 'Switch to dark'}
				onclick={toggleTheme}
			>
				{#if theme.current === 'dark'}
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
						<circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
					</svg>
				{:else}
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
					</svg>
				{/if}
			</button>
			<UserMenu />
		</div>
	</div>
</header>

<style>
	.header {
		background: var(--color-bg-secondary);
		border-bottom: 1px solid var(--color-border);
		padding: 0 12px;
		height: 54px;
		flex-shrink: 0;
		box-sizing: border-box;
		container: header / inline-size;
		position: relative;
		z-index: 30;
	}

	.header-content {
		display: flex;
		align-items: center;
		gap: 10px;
		height: 100%;
	}

	.zone-left {
		display: flex;
		align-items: center;
		gap: 10px;
		flex: 1;
		min-width: 0;
	}

	.logo {
		display: flex;
		flex-shrink: 0;
	}

	.title-block {
		min-width: 0;
		border-left: 1px solid var(--color-border);
		padding-left: 10px;
	}

	.title {
		margin: 0;
		font-size: 15px;
		font-weight: 600;
		color: var(--color-text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.subtitle,
	.breadcrumb {
		font-size: 12px;
		color: var(--color-text-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.breadcrumb {
		display: flex;
		gap: 6px;
		min-width: 0;
	}

	.breadcrumb a {
		color: var(--color-text-muted);
	}

	.breadcrumb a:hover {
		color: var(--color-text-secondary);
	}

	.breadcrumb .current {
		color: var(--color-text-secondary);
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.sep {
		flex-shrink: 0;
	}

	.wide-only {
		display: none;
		min-width: 0;
	}

	.zone-right {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}

	.space-switch {
		display: none;
		padding: 7px 12px;
		border-radius: 999px;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--color-text-hi);
		white-space: nowrap;
	}

	.space-switch:hover,
	.space-switch:focus-visible {
		background: var(--color-surface-hover);
	}

	@container header (min-width: 640px) {
		.space-switch {
			display: inline-flex;
		}
	}

	.icon-round {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		border: 1px solid var(--color-btn-ghost-border);
		color: var(--color-btn-ghost-text);
		background: var(--color-btn-ghost-bg);
	}

	.icon-round:hover {
		background: var(--color-btn-ghost-bg-hover);
		color: var(--color-btn-ghost-text-hover);
	}

	.icon-round svg {
		width: 16px;
		height: 16px;
	}

	.support {
		position: relative;
	}

	.dot {
		position: absolute;
		top: -1px;
		right: -1px;
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--color-accent);
		border: 2px solid var(--color-bg-secondary);
		box-sizing: content-box;
	}

	.console {
		position: relative;
		font-family: var(--font-mono);
		font-size: 12px;
		font-weight: 600;
	}

	.console.on {
		border-color: var(--color-accent);
		color: var(--color-accent);
	}

	.console.locked {
		color: var(--color-text-lo);
	}

	.console-lock {
		position: absolute;
		right: -3px;
		bottom: -3px;
		display: inline-flex;
		width: 12px;
		height: 12px;
		padding: 1px;
		box-sizing: border-box;
		border-radius: 50%;
		background: var(--color-bg-secondary);
		color: var(--color-text-lo);
	}

	.icon-round .console-lock svg {
		width: 100%;
		height: 100%;
	}

	@media (min-width: 641px) {
		.header {
			padding: 0 20px;
			height: 58px;
		}

		.title {
			font-size: 16px;
		}
	}

	@media (min-width: 768px) {
		.wide-only {
			display: block;
		}

		.header-content {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto minmax(max-content, 1fr);
			gap: 16px;
		}

		.zone-right {
			justify-self: end;
		}
	}
</style>
