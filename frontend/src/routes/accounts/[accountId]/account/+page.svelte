<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountView, AgentKeyIssued, CommandAccepted, NodeKeyIssued } from '#lib/apiTypes.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import HankoProfile from '#lib/components/HankoProfile.svelte';
	import IssuedKey from '#lib/components/IssuedKey.svelte';
	import CopyLine from '#lib/components/CopyLine.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import NodeInstall from '#lib/components/NodeInstall.svelte';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { formatDate, formatTime } from '#lib/format.js';
	import { issueBlocked, nodeNameOf, splitKeys } from '#lib/keys.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { NODE_INSTALL_COMMAND } from '#lib/nodeInstall.js';
	import { recheckSession } from '#lib/state/session.svelte.js';

	type Card = 'agent' | 'node';
	type Command = { action: 'mint-key'; label: string } | { action: 'revoke-key' } | { action: 'register-node' | 'revoke-node-key'; node: string };
	type Answered = CommandAccepted & { answer?: AgentKeyIssued | NodeKeyIssued };

	interface Pending {
		title: string;
		warning: string;
		confirmLabel: string;
		command: Command;
	}

	const MINT_WARNING = 'The key the account holds now stops working at once; the agent holding it is signed out.';
	const REVOKE_WARNING = "The account's agent key stops working at once and cannot be recovered; only a person can issue a new one.";
	const NOT_A_NODE_NAME = 'A node name is one word of lowercase letters, digits and hyphens, such as lab-a.';

	const res = new OwnResource<AccountView>();
	const keys = $derived(splitKeys(res.data?.keys ?? []));

	let label = $state('');
	let nodeInput = $state('');
	let pending = $state<Pending | null>(null);
	let sending = $state(false);
	let agentError = $state('');
	let nodeError = $state('');
	let agentIssued = $state.raw<AgentKeyIssued | null>(null);
	let nodeIssued = $state.raw<NodeKeyIssued | null>(null);

	const mintBlocked = $derived(issueBlocked('mint-key', { agent: agentIssued !== null, node: nodeIssued !== null }));
	const registerBlocked = $derived(issueBlocked('register-node', { agent: agentIssued !== null, node: nodeIssued !== null }));

	const cardOf = (command: Command): Card => (command.action === 'mint-key' || command.action === 'revoke-key' ? 'agent' : 'node');

	async function send(command: Command) {
		if (sending) return;
		pending = null;
		const card = cardOf(command);
		const blocked = issueBlocked(command.action, { agent: agentIssued !== null, node: nodeIssued !== null });
		if (card === 'agent') agentError = blocked ?? '';
		else nodeError = blocked ?? '';
		if (blocked) return;
		sending = true;
		try {
			const done = await postOwn<Answered>(page.url.pathname, command);
			if (command.action === 'mint-key') {
				agentIssued = (done.answer as AgentKeyIssued | undefined) ?? null;
				label = '';
			} else if (command.action === 'revoke-key') {
				agentIssued = null;
			} else if (command.action === 'register-node') {
				nodeIssued = (done.answer as NodeKeyIssued | undefined) ?? null;
				nodeInput = '';
			} else if (nodeIssued?.node === command.node) {
				nodeIssued = null;
			}
			void res.refresh();
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			const message = err instanceof OwnFetchError ? err.message : 'The command could not be sent. Check your connection and try again.';
			if (card === 'agent') agentError = message;
			else nodeError = message;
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

	function newNodeKey(node: string) {
		pending = {
			title: `A new key for ${node}?`,
			warning: `The key ${node} holds now stops working at once; give the node the new one.`,
			confirmLabel: 'New key',
			command: { action: 'register-node', node }
		};
	}

	function register() {
		const node = nodeNameOf(nodeInput);
		if (!node) {
			nodeError = NOT_A_NODE_NAME;
			return;
		}
		nodeInput = node;
		if (keys.nodes.some((k) => k.node === node)) newNodeKey(node);
		else void send({ action: 'register-node', node });
	}

	function revokeNode(node: string) {
		pending = {
			title: `Revoke ${node}'s key?`,
			warning: `The key ${node} holds stops working at once. The node stays listed, and registering its name again gives it a new key.`,
			confirmLabel: 'Revoke key',
			command: { action: 'revoke-node-key', node }
		};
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
				<div class="table-scroll">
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

		<ContentCard title="Node keys" subtitle="One key per node you registered, held by the node. A key is shown once, when it is minted.">
			{#if nodeIssued}
				<IssuedKey
					answer={nodeIssued}
					title="{nodeIssued.node}'s key"
					use="Give it to the node {nodeIssued.node} by installing it with these steps: the node sends the key in the header below, on the account's surface."
					ondone={() => (nodeIssued = null)}
				>
					<NodeInstall issued={nodeIssued} />
				</IssuedKey>
			{/if}
			{#if keys.nodes.length === 0}
				<EmptyState title="No node key" description="Register a node by its name here: the page then shows its key once, with the steps that install the node on its machine." />
			{:else}
				<div class="table-scroll">
					<table class="data-table">
						<thead>
							<tr><th>Node</th><th>Label</th><th>Created</th><th>Last used</th><th></th></tr>
						</thead>
						<tbody>
							{#each keys.nodes as k (k.node ?? k.label)}
								<tr>
									<td data-label="Node" class="mono">{k.node ?? '—'}</td>
									<td data-label="Label" class="mono">{k.label}</td>
									<td data-label="Created" class="num">{formatDate(k.created_at)}</td>
									<td data-label="Last used" class="num">{formatTime(k.last_used_at)}</td>
									<td data-label="" class="action">
										{#if k.node}
											{@const node = k.node}
											<div class="actions">
												<button type="button" class="btn-secondary small" disabled={sending || registerBlocked !== null} onclick={() => newNodeKey(node)}>New key</button>
												<button type="button" class="btn-secondary small" disabled={sending} onclick={() => revokeNode(node)}>Revoke key</button>
											</div>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<div class="upgrade">
					<p class="hint">To upgrade a node, run the install command on its machine again when it is not rented:</p>
					<CopyLine text={NODE_INSTALL_COMMAND} />
				</div>
			{/if}
			<form
				class="command"
				onsubmit={(e) => {
					e.preventDefault();
					register();
				}}
			>
				<label for="node-name">The node's name: lowercase letters, digits and hyphens</label>
				<div class="row">
					<input id="node-name" name="node" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="64" placeholder="lab-a" bind:value={nodeInput} />
					<button class="btn-primary" type="submit" disabled={sending || registerBlocked !== null}>Register a node</button>
				</div>
				{#if registerBlocked}<p class="hint">{registerBlocked}</p>{/if}
				{#if nodeError}<p class="error" role="alert">{nodeError}</p>{/if}
			</form>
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

	.small {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.command {
		margin-top: 14px;
	}

	.upgrade {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: 14px;
		min-width: 0;
	}

	.upgrade .hint {
		margin: 0;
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
