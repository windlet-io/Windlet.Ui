<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { WorkspaceMember, WorkspacePeopleRead } from '#lib/apiTypes.js';
	import CompanySignIn from '#lib/components/CompanySignIn.svelte';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import { providerName, type Admits } from '#lib/directory.js';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { formatDate } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { session } from '#lib/state/session.svelte.js';
	import { loadWorkspaces } from '#lib/state/workspaces.svelte.js';
	import { endAsk } from '#lib/workspaceEnd.js';

	interface Pending {
		title: string;
		warning: string;
		confirmLabel: string;
		variant: 'danger' | 'default';
		run: () => void;
	}

	const res = new OwnResource<WorkspacePeopleRead>();
	res.rereadOnWorkspaceChanges();

	const own = $derived(session.user?.accountId ?? '');
	const owner = $derived(res.data?.standing === 'owner');
	const name = $derived(res.data?.name ?? 'This workspace');

	let email = $state('');
	let busy = $state('');
	let actionError = $state('');
	let pending = $state<Pending | null>(null);
	let settling = $state(false);
	let admitResets = $state(0);

	const roleName = (role: string) => (role === 'owner' ? 'Owner' : role === 'admin' ? 'Admin' : 'Member');
	const intro = $derived(
		owner
			? 'You own this workspace: its settings are yours, and so are who stays in it and who is an admin.'
			: res.data?.standing === 'admin'
				? 'You are an admin: you and your agents manage every machine here, whoever brought it on.'
				: 'You are a member: you run jobs here, invite people and bring machines of your own on. Its owner and admins manage every machine.'
	);

	$effect(() => {
		void res.data;
		settling = false;
	});

	async function act(action: string, fields: Record<string, unknown>, key: string): Promise<boolean> {
		if (busy) return false;
		busy = key;
		actionError = '';
		try {
			await postOwn(page.url.pathname, { action, ...fields });
			return true;
		} catch (err) {
			actionError = err instanceof OwnFetchError ? err.message : 'That could not be done right now. Try again in a moment.';
			return false;
		} finally {
			busy = '';
		}
	}

	async function changed(action: string, fields: Record<string, unknown>, key: string) {
		pending = null;
		if (await act(action, fields, key)) settling = true;
	}

	async function admit(admits: Admits) {
		await act('admits', { admits }, 'admits');
		await res.refresh();
		admitResets += 1;
	}

	async function depart(action: 'leave' | 'close') {
		pending = null;
		if (await act(action, {}, action)) {
			await loadWorkspaces(own);
			await goto(accountHref(own, 'workspaces'));
		}
	}

	async function invite() {
		if (await act('invite', { email }, 'invite')) email = '';
	}

	function askRemove(m: WorkspaceMember) {
		pending = {
			title: `Remove ${m.email ?? 'this member'}?`,
			warning: 'From their next call this workspace no longer opens to them or their agents.',
			confirmLabel: 'Remove',
			variant: 'danger',
			run: () => void changed('remove', { memberId: m.member_id }, `remove-${m.member_id}`)
		};
	}

	function askHandOver(m: WorkspaceMember) {
		pending = {
			title: `Make ${m.email ?? 'this member'} the owner?`,
			warning: 'They own the workspace from now on, and you stay in it as a member.',
			confirmLabel: 'Hand over',
			variant: 'danger',
			run: () => void changed('handover', { memberId: m.member_id }, `handover-${m.member_id}`)
		};
	}

	function askRole(m: WorkspaceMember, roleId: 'admin' | 'member') {
		if (roleId === 'member') {
			void changed('role', { memberId: m.member_id, roleId }, `role-${m.member_id}`);
			return;
		}
		pending = {
			title: `Make ${m.email ?? 'this member'} an admin?`,
			warning: 'An admin, and their agents, manage every machine on this workspace, whoever brought it on: they can close and retire any of them.',
			confirmLabel: 'Make admin',
			variant: 'default',
			run: () => void changed('role', { memberId: m.member_id, roleId }, `role-${m.member_id}`)
		};
	}

	function askDisconnect() {
		pending = {
			title: 'Disconnect the company directory?',
			warning: 'Everyone here opens this workspace with their own Windlet sign-in again. Someone who only ever signed in with the company has no other way in: invite them at their email address.',
			confirmLabel: 'Disconnect',
			variant: 'danger',
			run: () => void changed('disconnect', {}, 'disconnect')
		};
	}

	function askEnd() {
		pending = owner
			? {
					...endAsk(true, name),
					variant: 'danger',
					run: () => void depart('close')
				}
			: {
					...endAsk(false, name),
					variant: 'danger',
					run: () => void depart('leave')
				};
	}

	onMount(() => {
		void res.load();
		return () => res.dispose();
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see who works in this workspace." />

{#if res.data}
	<div class="page">
		<PageIntro label={`Your role: ${roleName(res.data.standing ?? 'member')}`} text={intro} />
		{#if actionError}<p class="error" role="alert">{actionError}</p>{/if}

		<ContentCard title="People">
			<ul class="rows">
				{#each res.data.members as m (m.member_id)}
					<li class="row">
						<div class="what">
							<span class="name">{m.email ?? 'A member'}{m.member_id === own ? ' (you)' : ''}</span>
							<span class="sub">{roleName(m.role)} · since {formatDate(m.joined_at)}</span>
						</div>
						{#if owner && m.role !== 'owner'}
							<div class="actions">
								{#if m.role === 'admin'}
									<button type="button" class="btn-secondary small" disabled={!!busy || settling} onclick={() => askRole(m, 'member')}>Make member</button>
								{:else}
									<button type="button" class="btn-secondary small" disabled={!!busy || settling} onclick={() => askRole(m, 'admin')}>Make admin</button>
								{/if}
								<button type="button" class="btn-secondary small" disabled={!!busy || settling} onclick={() => askHandOver(m)}>Make owner</button>
								<button type="button" class="btn-secondary small danger" disabled={!!busy || settling} onclick={() => askRemove(m)}>Remove</button>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</ContentCard>

		<ContentCard
			title="Invite someone"
			subtitle={res.data.directory
				? `They join by signing in with the ${providerName(res.data.directory.provider)} account that has this address.`
				: 'They find the invitation on their Workspaces page once they sign in with this address.'}
			info
		>
			<form
				class="line"
				onsubmit={(e) => {
					e.preventDefault();
					void invite();
				}}
			>
				<input type="email" aria-label="Email address" maxlength="256" placeholder="maria@example.com" autocomplete="off" bind:value={email} />
				<button class="btn-primary" type="submit" disabled={!email.trim() || !!busy}>{busy === 'invite' ? 'Inviting…' : 'Invite'}</button>
			</form>
			{#if res.data.invitations.length > 0}
				<ul class="rows waiting">
					{#each res.data.invitations as i (i.invitation_id)}
						<li class="row">
							<div class="what">
								<span class="name">{i.email}</span>
								<span class="sub">Invited by {i.invited_by_email ?? 'a member'} · until {formatDate(i.expires_at)}{i.emailed === 'sent' ? ' · emailed' : i.emailed === 'waiting' ? ' · not emailed yet' : ''}</span>
								{#if i.emailed === 'refused'}<span class="sub refused">The email could not be delivered to this address: tell them another way, or withdraw it.</span>{/if}
							</div>
							<div class="actions">
								<button type="button" class="btn-secondary small" disabled={!!busy} onclick={() => act('cancel', { invitationId: i.invitation_id }, `cancel-${i.invitation_id}`)}>Withdraw</button>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</ContentCard>

		{#key admitResets}
			<CompanySignIn
				workspace={res.data.workspace_id}
				connected={res.data.directory ?? null}
				admits={res.data.admits}
				{owner}
				busy={!!busy || settling}
				onadmits={(admits) => void admit(admits)}
				ondisconnect={askDisconnect}
			/>
		{/key}

		<ContentCard title={owner ? 'Close the workspace' : 'Leave the workspace'} subtitle={owner ? 'Hand it over first if it should go on without you.' : 'It stops opening to you and your agents.'} info>
			<button type="button" class="btn-secondary danger" disabled={!!busy} onclick={askEnd}>{owner ? 'Close it…' : 'Leave…'}</button>
		</ContentCard>
	</div>
{/if}

<ConfirmModal show={pending !== null} title={pending?.title ?? ''} confirmLabel={pending?.confirmLabel ?? 'Confirm'} variant={pending?.variant ?? 'default'} onconfirm={() => pending?.run()} oncancel={() => (pending = null)}>
	{pending?.warning ?? ''}
</ConfirmModal>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: 16px;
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

	.rows.waiting {
		margin-top: 12px;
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

	.refused {
		color: var(--color-danger);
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

	.danger {
		color: var(--color-danger);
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
