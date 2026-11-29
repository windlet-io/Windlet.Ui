<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { WorkspaceEntry, WorkspaceList } from '#lib/apiTypes.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { formatDate } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { session } from '#lib/state/session.svelte.js';
	import { loadWorkspaces, workspaces as shared } from '#lib/state/workspaces.svelte.js';
	import WorkMark from '#lib/components/WorkMark.svelte';
	import { workOf } from '#lib/workspaceWork.js';
	import { endAsk, type EndAsk } from '#lib/workspaceEnd.js';

	const res = new OwnResource<WorkspaceList>();
	res.rereadOnWorkspaceChanges();

	const accountId = $derived(page.params.accountId ?? '');
	const own = $derived(session.user?.accountId ?? '');
	const workspaces = $derived(res.data?.workspaces ?? []);
	const invitations = $derived(res.data?.invitations ?? []);
	const workIn = (id: string) => workOf(shared.list.find((w) => w.workspace_id === id));

	let name = $state('');
	let busy = $state('');
	let actionError = $state('');
	let opening = $state<string | null>(null);
	let ending = $state<(EndAsk & { workspace: WorkspaceEntry; owner: boolean }) | null>(null);

	const standing = (role: string) => (role === 'owner' ? 'You own it' : role === 'admin' ? 'You are an admin' : 'You are a member');

	$effect(() => {
		const target = opening;
		if (target && workspaces.some((w) => w.workspace_id === target)) {
			opening = null;
			void loadWorkspaces(own).then(() => goto(accountHref(target, 'members')));
		}
	});

	async function act(action: string, fields: Record<string, unknown>, key: string) {
		if (busy) return;
		busy = key;
		actionError = '';
		try {
			const done = await postOwn<{ id: string | null; correlationId: string | null }>(page.url.pathname, { action, ...fields });
			if (action === 'create') {
				name = '';
				opening = done.correlationId ?? done.id;
			}
			void loadWorkspaces(own);
			void res.refresh();
		} catch (err) {
			actionError = err instanceof OwnFetchError ? err.message : 'That could not be done right now. Try again in a moment.';
		} finally {
			busy = '';
		}
	}

	function askEnd(w: WorkspaceEntry) {
		const owner = w.role === 'owner';
		ending = { ...endAsk(owner, w.name ?? 'this workspace'), workspace: w, owner };
	}

	async function end() {
		const asked = ending;
		ending = null;
		if (!asked || busy) return;
		const key = `end-${asked.workspace.workspace_id}`;
		busy = key;
		actionError = '';
		try {
			await postOwn(accountHref(asked.workspace.workspace_id, 'members'), { action: asked.owner ? 'close' : 'leave' });
			await loadWorkspaces(own);
			void res.refresh();
		} catch (err) {
			actionError = err instanceof OwnFetchError ? err.message : 'That could not be done right now. Try again in a moment.';
		} finally {
			busy = '';
		}
	}

	onMount(() => {
		void res.load();
		return () => res.dispose();
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to work with other people in a workspace." />

{#if accountId !== own && own}
	<p class="note">Your workspaces are on <a href={accountHref(own, 'workspaces')}>your own account</a>.</p>
{:else if res.data}
	<div class="page">
		{#if actionError}<p class="error" role="alert">{actionError}</p>{/if}

		{#if invitations.length > 0}
			<ContentCard title="Invitations" subtitle="Joining shows your email address to the workspace's people.">
				<ul class="rows">
					{#each invitations as i (i.invitation_id)}
						<li class="row">
							<div class="what">
								<span class="name">{i.workspace_name ?? 'A workspace'}</span>
								<span class="sub">From {i.invited_by_email ?? 'a member'} · until {formatDate(i.expires_at)}</span>
							</div>
							<div class="actions">
								<button type="button" class="btn-primary small" disabled={!!busy} onclick={() => act('accept', { invitationId: i.invitation_id }, `accept-${i.invitation_id}`)}>
									{busy === `accept-${i.invitation_id}` ? 'Joining…' : 'Join'}
								</button>
								<button type="button" class="btn-secondary small" disabled={!!busy} onclick={() => act('decline', { invitationId: i.invitation_id }, `decline-${i.invitation_id}`)}>Decline</button>
							</div>
						</li>
					{/each}
				</ul>
			</ContentCard>
		{/if}

		<ContentCard title="Where you work" subtitle="A workspace is an account several people work in: the same machines, images, data and orders for everyone in it. Your own account stays yours." info>
			<ul class="rows">
				<li class="row">
					<div class="what">
						<span class="name">Your own account</span>
						<span class="sub">Yours alone</span>
					</div>
					<div class="actions"><a class="btn-secondary small" href={accountHref(own)}>Open</a></div>
				</li>
				{#each workspaces as w (w.workspace_id)}
					<li class="row">
						<div class="what">
							<span class="name">{w.name ?? 'A workspace'} <WorkMark work={workIn(w.workspace_id)} /></span>
							<span class="sub">{standing(w.role)} · since {formatDate(w.joined_at)}{workIn(w.workspace_id) ? ` · ${workIn(w.workspace_id)}` : ''}</span>
						</div>
						<div class="actions">
							<button type="button" class="btn-secondary small danger" disabled={!!busy} onclick={() => askEnd(w)}>
								{busy === `end-${w.workspace_id}` ? (w.role === 'owner' ? 'Closing…' : 'Leaving…') : w.role === 'owner' ? 'Close…' : 'Leave…'}
							</button>
							<a class="btn-secondary small" href={accountHref(w.workspace_id, 'members')}>People</a>
							<a class="btn-primary small" href={accountHref(w.workspace_id)}>Open</a>
						</div>
					</li>
				{/each}
			</ul>
			{#if workspaces.length === 0}
				<EmptyState title="No shared workspace yet" description="Open one below, or ask someone to invite you to theirs." />
			{/if}
		</ContentCard>

		<ContentCard title="Open a workspace" subtitle="You own it, and invite the people you work with." info>
			<form
				class="line"
				onsubmit={(e) => {
					e.preventDefault();
					void act('create', { name }, 'create');
				}}
			>
				<input aria-label="The workspace's name" maxlength="80" placeholder="Acme Robotics" autocomplete="off" bind:value={name} />
				<button class="btn-primary" type="submit" disabled={!name.trim() || !!busy || opening !== null}>{busy === 'create' || opening ? 'Opening…' : 'Open it'}</button>
			</form>
		</ContentCard>
	</div>
{/if}

<ConfirmModal show={ending !== null} title={ending?.title ?? ''} confirmLabel={ending?.confirmLabel ?? 'Confirm'} variant="danger" onconfirm={() => void end()} oncancel={() => (ending = null)}>
	{ending?.warning ?? ''}
</ConfirmModal>

<style>
	.danger {
		color: var(--color-danger);
	}

	.page {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.note {
		font-size: 0.9rem;
		color: var(--color-text-med);
	}

	.error {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	.rows {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 10px 0;
		border-top: 1px solid var(--color-border);
	}

	.row:first-child {
		border-top: 0;
	}

	.what {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.name {
		font-size: 0.9rem;
		overflow-wrap: anywhere;
	}

	.sub {
		font-size: 0.78rem;
		color: var(--color-text-lo);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.small {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.line {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.line input {
		flex: 1 1 180px;
		min-width: 0;
		box-sizing: border-box;
		font-size: 16px;
		padding: 9px 12px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
	}

	@media (min-width: 641px) {
		.line input {
			font-size: 0.9rem;
		}
	}
</style>
