<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountKey, AccountSetting, AccountView, AgentKeyIssued, CommandAccepted } from '#lib/apiTypes.js';
	import { CLOSE_BUTTON, CLOSE_NOT_SENT, CLOSE_SAYS, CLOSE_TITLE, closeConfirm, closeShows } from '#lib/closeAccount.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import HankoProfile from '#lib/components/HankoProfile.svelte';
	import { providerName } from '#lib/directory.js';
	import IssuedKey from '#lib/components/IssuedKey.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import SettingGrid from '#lib/components/SettingGrid.svelte';
	import SettingTile from '#lib/components/SettingTile.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatDate, formatTime } from '#lib/format.js';
	import { issueBlocked, keyLastUsed, splitKeys, lastUsedShown } from '#lib/keys.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { settingLine, valueLabel } from '#lib/settings.js';
	import { live } from '#lib/state/live.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';
	import { recheckSession, session } from '#lib/state/session.svelte.js';

	type Command = { action: 'mint-key'; label: string } | { action: 'revoke-key'; keyId: string };
	type Answered = CommandAccepted & { answer?: AgentKeyIssued };

	interface Pending {
		title: string;
		warning: string;
		confirmLabel: string;
		command: Command;
	}

	const REVOKE_WARNING = 'That key stops working at once and cannot be recovered, and the agent holding it is signed out. The other keys keep working.';

	const res = new OwnResource<AccountView>();
	res.rereadOnAccountChanges();
	const keys = $derived(splitKeys(res.data?.keys ?? []));
	const agentPaging = new Paging('agent-keys');
	const agentShown = $derived(agentPaging.of(keys.agent));

	let label = $state('');
	let pending = $state<Pending | null>(null);
	let sending = $state(false);
	let agentError = $state('');
	let agentIssued = $state.raw<AgentKeyIssued | null>(null);

	const modelKey = $derived(res.data?.model_keys?.find((k) => k.provider === 'openai') ?? null);
	const ownAccount = $derived(session.user?.accountId === res.data?.account_id);
	const sections = $derived([
		{ id: 'details', label: 'Details' },
		{ id: 'agent', label: 'Agent' },
		...(ownAccount ? [{ id: 'console', label: 'Console' }] : []),
		{ id: 'settings', label: 'Settings' }
	]);
	let section = $state('details');
	let modelKeyInput = $state('');
	let modelKeySending = $state(false);
	let modelKeyError = $state('');
	let modelKeyClearing = $state(false);

	async function sendModelKey(command: { action: 'set-model-key'; key: string } | { action: 'clear-model-key' }) {
		if (modelKeySending) return;
		modelKeyClearing = false;
		modelKeySending = true;
		modelKeyError = '';
		try {
			await postOwn<CommandAccepted>(page.url.pathname, command);
			modelKeyInput = '';
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			modelKeyError = err instanceof OwnFetchError ? err.message : 'That could not be sent. Check your connection and try again.';
		} finally {
			await res.refresh();
			modelKeySending = false;
		}
	}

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

	const canClose = $derived(closeShows(session.user?.accountId, res.data?.account_id));
	const closeAsked = $derived(closeConfirm(res.data?.email));
	let closeAsking = $state(false);
	let closing = $state(false);
	let closeError = $state('');

	async function closeAccount() {
		closeAsking = false;
		if (closing || !canClose) return;
		closing = true;
		closeError = '';
		try {
			await postOwn<CommandAccepted>(page.url.pathname, { action: 'close-account' });
			window.location.href = '/logout';
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			closeError = err instanceof OwnFetchError ? err.message : CLOSE_NOT_SENT;
			closing = false;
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

	function revokeAgent(key: AccountKey) {
		pending = { title: `Revoke ${key.label}?`, warning: REVOKE_WARNING, confirmLabel: 'Revoke', command: { action: 'revoke-key', keyId: key.id ?? '' } };
	}

	onMount(() => {
		void res.load();
		return () => res.dispose();
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Your account holds your agents' keys and your sign-in methods." />

{#if res.data}
	<div class="page">
		<ContentCard title="Account" subtitle="This account, how you sign in, the keys your agents hold, what the Console runs on and how the account behaves." info>
			<Tabs tabs={sections} bind:active={section} label="Account" />
			<div id="panel-details" class="tab-pane" role="tabpanel" aria-labelledby="tab-details" hidden={section !== 'details'}>
				<ContentCard title="This account">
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
				<ContentCard title="Sign-in methods" subtitle="How you sign in. Open one to change it." info>
					{#if session.user?.signedInWith}
						<p class="company">You are signed in with your company's {providerName(session.user.signedInWith)} account.</p>
					{/if}
					{#if !session.user?.signedInWith || session.user.ownSignIn}
						<HankoProfile />
					{/if}
				</ContentCard>
			</div>
			<div id="panel-agent" class="tab-pane" role="tabpanel" aria-labelledby="tab-agent" hidden={section !== 'agent'}>
				<ContentCard title="Agent keys" subtitle="The keys your agents hold on Windlet's BEST surface, up to 10, one per machine or service. A new sign-in or a key you mint adds one, and the others keep working. A key is shown once, when it is minted.">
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
									{#each agentShown.items as k (k.id)}
										<tr>
											<td data-label="Label" class="mono">{k.label}</td>
											<td data-label="Created" class="num">{formatDate(k.created_at)}</td>
											<td data-label="Last used" class="num">{lastUsedShown(keyLastUsed(k, live.keyUses, live.nodeReadings), res.data?.last_use_known, formatTime)}</td>
											<td data-label="" class="action">
												<button type="button" class="btn-secondary small" disabled={sending} onclick={() => revokeAgent(k)}>Revoke</button>
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
						<Pager shown={agentShown} paging={agentPaging} label="Pages of agent keys" />
					{/if}
					<form
						class="command"
						onsubmit={(e) => {
							e.preventDefault();
							void send({ action: 'mint-key', label });
						}}
					>
						<label for="key-label">Label for a new key, such as the machine that holds it (optional, shown here next to it)</label>
						<div class="row">
							<input id="key-label" name="label" autocomplete="off" maxlength="80" placeholder="account page" bind:value={label} />
							<button class="btn-primary" type="submit" disabled={sending || mintBlocked !== null}>Mint a key</button>
						</div>
						{#if mintBlocked}<p class="hint">{mintBlocked}</p>{/if}
						{#if agentError}<p class="error" role="alert">{agentError}</p>{/if}
					</form>
				</ContentCard>
			</div>
			{#if ownAccount}
				<div id="panel-console" class="tab-pane" role="tabpanel" aria-labelledby="tab-console" hidden={section !== 'console'}>
					<ContentCard title="OpenAI key" subtitle="The Console runs on Windlet's key. Add your own and it runs on yours instead, and OpenAI bills you. It is kept encrypted and never shown again.">
						{#if !res.data.model_keys}
							<p class="hint">Whether you hold a key could not be read just now. Reload the page to try again.</p>
						{:else}
							{#if modelKey?.configured}
								<p class="key-held">
									<span>Your key ending in <span class="mono">{modelKey.key_hint}</span>{modelKey.set_at ? `, set ${formatDate(modelKey.set_at)}` : ''}</span>
									<button type="button" class="btn-secondary small" disabled={modelKeySending} onclick={() => (modelKeyClearing = true)}>Clear</button>
								</p>
							{/if}
							<form
								class="command"
								onsubmit={(e) => {
									e.preventDefault();
									void sendModelKey({ action: 'set-model-key', key: modelKeyInput });
								}}
							>
								<label for="model-key">{modelKey?.configured ? 'Replace it' : 'Your key'}</label>
								<div class="row">
									<input id="model-key" type="password" bind:value={modelKeyInput} maxlength="512" autocomplete="off" autocapitalize="off" spellcheck="false" disabled={modelKeySending} />
									<button type="submit" class="btn-primary" disabled={modelKeySending || modelKeyInput.trim() === ''}>{modelKeySending ? 'Saving…' : 'Save'}</button>
								</div>
							</form>
							{#if modelKeyError}<p class="error" role="alert">{modelKeyError}</p>{/if}
						{/if}
					</ContentCard>
				</div>
			{/if}
			<div id="panel-settings" class="tab-pane" role="tabpanel" aria-labelledby="tab-settings" hidden={section !== 'settings'}>
				<ContentCard title="Settings" subtitle="How this account behaves. Your agent reads and changes the same settings, with get-settings and set-setting." info>
					{#if !res.data.settings}
						<p class="hint">The settings could not be read just now. Reload the page to try again.</p>
					{:else}
						<SettingGrid>
							{#each res.data.settings as s (s.name)}
								<SettingTile title={s.label} about={[s.description]}>
									{#key settingResets}
										<div class="choices">
											{#each s.values as v (v)}
												<label class="choice">
													<input type="radio" name={s.name} value={v} checked={s.value === v} disabled={settingSending !== null} onchange={() => choose(s, v)} />
													{valueLabel(s, v)}
												</label>
											{/each}
										</div>
									{/key}
									<p class="hint">{settingSending === s.name ? 'Saving…' : settingLine(s, res.data.account_id)}</p>
								</SettingTile>
							{/each}
						</SettingGrid>
						{#if settingError}<p class="error" role="alert">{settingError}</p>{/if}
					{/if}
				</ContentCard>
			</div>
		</ContentCard>
		{#if canClose}
			<ContentCard title={CLOSE_TITLE} subtitle={CLOSE_SAYS.join(' ')} info>
				<button type="button" class="btn-secondary danger" disabled={closing} onclick={() => (closeAsking = true)}>{CLOSE_BUTTON}</button>
				{#if closeError}<p class="error" role="alert">{closeError}</p>{/if}
			</ContentCard>
		{/if}
	</div>
{/if}

<ConfirmModal show={closeAsking} title={closeAsked.title} confirmLabel={closeAsked.confirmLabel} variant="danger" onconfirm={() => void closeAccount()} oncancel={() => (closeAsking = false)}>
	<p class="confirm-says">{closeAsked.warning}</p>
	<p class="confirm-says">{closeAsked.first}</p>
</ConfirmModal>

<ConfirmModal
	show={modelKeyClearing}
	title="Clear your OpenAI key?"
	confirmLabel="Clear it"
	variant="danger"
	onconfirm={() => void sendModelKey({ action: 'clear-model-key' })}
	oncancel={() => (modelKeyClearing = false)}
>
	The Console goes back to Windlet's key, with the same daily allowance.
</ConfirmModal>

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
	.company {
		margin: 0;
		font-size: 0.85rem;
	}

	.tab-pane {
		container: pane / inline-size;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		padding-top: 12px;
	}

	.tab-pane[hidden] {
		display: none;
	}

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

	@container pane (min-width: 620px) {
		.facts {
			grid-auto-flow: column;
			grid-template-columns: none;
			grid-template-rows: auto auto;
			grid-auto-columns: auto;
			justify-content: start;
			gap: 2px 48px;
		}
	}

	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 18px;
	}

	.choice {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.9rem;
		color: var(--color-text-hi);
		cursor: pointer;
	}

	.confirm-says {
		margin: 0 0 8px;
	}

	.key-held {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin: 0;
		font-size: 0.9rem;
		color: var(--color-text-hi);
	}

	.danger {
		color: var(--color-danger);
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
