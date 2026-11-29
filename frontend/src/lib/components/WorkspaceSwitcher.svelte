<script lang="ts">
	import { page } from '$app/state';
	import { accountHref } from '#lib/navItems.js';
	import { session } from '#lib/state/session.svelte.js';
	import { shownAccount, workspaces } from '#lib/state/workspaces.svelte.js';
	import WorkMark from '#lib/components/WorkMark.svelte';
	import { workElsewhere, workOf } from '#lib/workspaceWork.js';

	let open = $state(false);

	const own = $derived(session.user?.accountId ?? '');
	const current = $derived(shownAccount(page.url.pathname));
	const shown = $derived(current === own ? 'Your account' : (workspaces.list.find((w) => w.workspace_id === current)?.name ?? 'Workspace'));
	const waiting = $derived(workspaces.invitations.length);

	const standing = (role: string) => (role === 'owner' ? 'You own it' : role === 'admin' ? 'You are an admin' : 'You are a member');

	function close() {
		open = false;
	}
</script>

<svelte:window
	onclick={(e) => {
		if (open && !(e.target as Element).closest('.switcher')) close();
	}}
	onkeydown={(e) => {
		if (e.key === 'Escape') close();
	}}
/>

{#if own}
	<div class="switcher">
		<button type="button" class="current" onclick={() => (open = !open)} aria-haspopup="true" aria-expanded={open}>
			<span class="label">{shown}</span>
			<WorkMark work={workElsewhere(workspaces.list, current)} />
			{#if waiting > 0}<span class="badge" aria-label="{waiting} invitations waiting">{waiting}</span>{/if}
			<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9" /></svg>
		</button>
		{#if open}
			<div class="menu" role="menu">
				<a class="item" class:on={current === own} role="menuitem" href={accountHref(own)} onclick={close}>
					<span class="name">Your own account</span>
					<span class="sub">Yours alone</span>
				</a>
				{#each workspaces.list as w (w.workspace_id)}
					<a class="item" class:on={current === w.workspace_id} role="menuitem" href={accountHref(w.workspace_id)} onclick={close}>
						<span class="name">{w.name ?? 'A workspace'} <WorkMark work={workOf(w)} /></span>
						<span class="sub">{workOf(w) ?? standing(w.role)}</span>
					</a>
				{/each}
				<div class="divider"></div>
				<a class="item" role="menuitem" href={accountHref(own, 'workspaces')} onclick={close}>
					<span class="name">Workspaces…</span>
					<span class="sub">{waiting > 0 ? `${waiting} invitation${waiting === 1 ? '' : 's'} waiting` : 'Open one, or answer an invitation'}</span>
				</a>
			</div>
		{/if}
	</div>
{/if}

<style>
	.switcher {
		position: relative;
		min-width: 0;
		max-width: 200px;
	}

	.current {
		display: flex;
		align-items: center;
		gap: 6px;
		max-width: 100%;
		padding: 6px 10px;
		font-size: 0.82rem;
		color: var(--color-text-hi);
		background: transparent;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
		cursor: pointer;
	}

	.label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.badge {
		flex: none;
		min-width: 16px;
		padding: 0 4px;
		font-size: 0.7rem;
		line-height: 16px;
		text-align: center;
		color: var(--color-canvas);
		background: var(--color-accent);
		border-radius: 8px;
	}

	.menu {
		position: absolute;
		top: calc(100% + 6px);
		right: 0;
		z-index: 40;
		width: 240px;
		padding: 6px;
		background: var(--color-bg-secondary);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
		box-shadow: 0 8px 24px rgb(0 0 0 / 30%);
	}

	.item {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 8px 10px;
		text-decoration: none;
		border-radius: 6px;
	}

	.item:hover,
	.item.on {
		background: var(--color-bg-tertiary, rgb(255 255 255 / 6%));
	}

	.name {
		overflow: hidden;
		font-size: 0.85rem;
		color: var(--color-text-hi);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.sub {
		font-size: 0.75rem;
		color: var(--color-text-lo);
	}

	.divider {
		height: 1px;
		margin: 6px 0;
		background: var(--color-border);
	}
</style>
