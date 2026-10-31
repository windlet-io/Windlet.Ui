<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountSetting, AccountView, AgentKeyIssued, CommandAccepted } from '#lib/apiTypes.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import HankoProfile from '#lib/components/HankoProfile.svelte';
	import IssuedKey from '#lib/components/IssuedKey.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatDate, formatTime } from '#lib/format.js';
	import { issueBlocked, splitKeys } from '#lib/keys.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { settingLine, valueLabel } from '#lib/settings.js';
	import { recheckSession } from '#lib/state/session.svelte.js';

	type Command = { action: 'mint-key'; label: string } | { action: 'revoke-key' };
	type Answered = CommandAccepted & { answer?: AgentKeyIssued };

	interface Pending {
		title: string;
		warning: string;
		confirmLabel: string;
		command: Command;
	}

	const MINT_WARNING = 'The key the account holds now stops working at once; the agent holding it is signed out.';
	const REVOKE_WARNING = "The account's agent key stops working at once and cannot be recovered; only a person can issue a new one.";

	const res = new OwnResource<AccountView>();
	const keys = $derived(splitKeys(res.data?.keys ?? []));

	let label = $state('');
	let pending = $state<Pending | null>(null);
	let sending = $state(false);
	let agentError = $state('');
	let agentIssued = $state.raw<AgentKeyIssued | null>(null);

	let settingSending = $state<string | null>(null);
	let settingError = $state('');
	let settingResets = $state(0);

	async function choose(setting: AccountSetting, value: string) {
		if (settingSending || value === setting.value) return;
		settingSending = setting.name;
		settingError = '';
		try {
			await postOwn<CommandAccepted>(page.url.pathname, { action: 'set-setting', name: setting.name, value });
			await res.refresh();
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			settingError = err instanceof OwnFetchError ? err.message : 'The setting could not be changed. Check your connection and try again.';
			await res.refresh();
			settingResets += 1;
		} finally {
			settingSending = null;
		}
	}

	const mintBlocked = $derived(issueBlocked('mint-key', { agent: agentIssued !== null, node: false }));

	async function send(command: Command) {
		if (sending) return;
		pending = null;
		const blocked = issueBlocked(command.action, { agent: agentIssued !== null, node: false });
		agentError = blocked ?? '';
		if (blocked) return;
		sending = true;
		try {
			const done = await postOwn<Answered>(page.url.pathname, command);
			if (command.action === 'mint-key') {
				agentIssued = done.answer ?? null;
				label = '';
			} else {
				agentIssued = null;
			}
			void res.refresh();
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			agentError = err instanceof OwnFetchError ? err.message : 'The command could not be sent. Check your connection and try again.';
		} finally {
			sending = false;
		}
	}

	function mint() {
		const command: Command = { action: 'mint-key', label };
		if (keys.agent.length === 0) void send(command);
		else pending = { title: 'Replace the agent key?', warning: MINT_WARNING, confirmLabel: 'Replace', command };
	}

	function revokeAgent() {
		pending = { title: 'Revoke the agent key?', warning: REVOKE_WARNING, confirmLabel: 'Revoke', command: { action: 'revoke-key' } };
	}

	onMount(() => {
		void res.load();
		return () => res.dispose();
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Your account holds your agents' keys and your sign-in methods." />

{#if res.data}
	<div class="page">
		<ContentCard title="Agent key" subtitle="The one key your agent holds on Windlet's BEST surface. A new sign-in or a key you mint replaces it. A key is shown once, when it is minted.">
			{#if agentIssued}
				<IssuedKey
					answer={agentIssued}
					title="Your agent's key"
					use="Give it to your agent with these: it sends the key in the header below, on the account's surface."
					ondone={() => (agentIssued = null)}
				/>
			{/if}
			{#if keys.agent.length === 0}
				<EmptyState title="No agent key" description="Mint a key here and give it to your agent, or approve an agent that signs in with the device flow.">
					<a class="btn-secondary" href="/activate">Have a code from your agent? Approve it here</a>
				</EmptyState>
			{:else}
				<div class="table-scroll" {@attach fitTable}>
					<table class="data-table">
						<thead>
							<tr><th>Label</th><th>Created</th><th>Last used</th><th></th></tr>
						</thead>
						<tbody>
							{#each keys.agent as k (k.label)}
								<tr>
									<td data-label="Label" class="mono">{k.label}</td>
									<td data-label="Created" class="num">{formatDate(k.created_at)}</td>
									<td data-label="Last used" class="num">{formatTime(k.last_used_at)}</td>
									<td data-label="" class="action">
										<button type="button" class="btn-secondary small" disabled={sending} onclick={revokeAgent}>Revoke</button>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
			<form
				class="command"
				onsubmit={(e) => {
					e.preventDefault();
					mint();
				}}
			>
				<label for="key-label">Label for {keys.agent.length === 0 ? 'the' : 'a new'} key (optional, shown here next to it)</label>
				<div class="row">
					<input id="key-label" name="label" autocomplete="off" maxlength="80" placeholder="account page" bind:value={label} />
					<button class="btn-primary" type="submit" disabled={sending || mintBlocked !== null}>{keys.agent.length === 0 ? 'Mint a key' : 'Replace'}</button>
				</div>
				{#if mintBlocked}<p class="hint">{mintBlocked}</p>{/if}
				{#if agentError}<p class="error" role="alert">{agentError}</p>{/if}
			</form>
		</ContentCard>

		<ContentCard title="Settings" subtitle="How this account behaves. Your agent reads and changes the same settings, with get-settings and set-setting.">
			{#if !res.data.settings}
				<p class="hint">The settings could not be read just now. Reload the page to try again.</p>
			{:else}
				{#each res.data.settings as s (s.name)}
					<fieldset class="setting" disabled={settingSending !== null}>
						<legend>{s.label}</legend>
						<p class="hint">{s.description}</p>
						{#key settingResets}
							<div class="choices">
								{#each s.values as v (v)}
									<label class="choice">
										<input type="radio" name={s.name} value={v} checked={s.value === v} onchange={() => choose(s, v)} />
										{valueLabel(s, v)}
									</label>
								{/each}
							</div>
						{/key}
						<p class="hint">{settingSending === s.name ? 'Saving…' : settingLine(s, res.data.account_id)}</p>
					</fieldset>
				{/each}
				{#if settingError}<p class="error" role="alert">{settingError}</p>{/if}
			{/if}
		</ContentCard>

		<ContentCard title="Sign-in methods" subtitle="Passkeys and email addresses for this account">
			<HankoProfile />
		</ContentCard>

		<ContentCard title="Account">
			<dl class="facts">
				<dt>Account</dt>
				<dd class="mono">{res.data.account_id}</dd>
				{#if res.data.email}
					<dt>Email</dt>
					<dd>{res.data.email}</dd>
				{/if}
				<dt>Since</dt>
				<dd>{formatDate(res.data.created_at)}</dd>
			</dl>
		</ContentCard>
	</div>
{/if}

<ConfirmModal
	show={pending !== null}
	title={pending?.title ?? ''}
	confirmLabel={pending?.confirmLabel ?? 'Confirm'}
	variant="danger"
	onconfirm={() => {
		if (pending) void send(pending.command);
	}}
	oncancel={() => (pending = null)}
>
	{pending?.warning ?? ''}
</ConfirmModal>

<style>
	.facts {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: 6px 16px;
		margin: 0;
		font-size: 0.85rem;
	}

	.facts dt {
		color: var(--color-text-lo);
	}

	.facts dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.setting {
		border: 0;
		margin: 0;
		padding: 0;
		min-width: 0;
	}

	.setting legend {
		padding: 0;
		font-weight: 600;
		font-size: 0.9rem;
		color: var(--color-text-hi);
	}

	.setting > .hint:first-of-type {
		margin-top: 4px;
	}

	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 18px;
		margin-top: 10px;
	}

	.choice {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.9rem;
		color: var(--color-text-hi);
		cursor: pointer;
	}

	.small {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.command {
		margin-top: 14px;
	}

	.command label {
		display: block;
		font-size: 0.82rem;
		color: var(--color-text-med);
		margin-bottom: 6px;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.row input {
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

	.row button {
		flex: 0 0 auto;
	}

	.error {
		margin: 8px 0 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	.hint {
		margin: 8px 0 0;
		font-size: 0.85rem;
		color: var(--color-text-lo);
	}

	@media (min-width: 641px) {
		.row input {
			font-size: 0.9rem;
		}
	}
</style>
