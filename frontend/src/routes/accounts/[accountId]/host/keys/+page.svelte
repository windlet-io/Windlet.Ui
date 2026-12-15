<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountView, CommandAccepted, NodeKeyIssued } from '#lib/apiTypes.js';
	import BringMachineOn from '#lib/components/BringMachineOn.svelte';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import CopyLine from '#lib/components/CopyLine.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import IssuedKey from '#lib/components/IssuedKey.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import NodeInstall from '#lib/components/NodeInstall.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatDate, formatTime } from '#lib/format.js';
	import { issueBlocked, keyLastUsed, nodeNameOf, splitKeys } from '#lib/keys.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { NODE_INSTALL_COMMAND, OLD_NODE_GUIDE, OLD_NODE_MOVE } from '#lib/nodeInstall.js';
	import { guideHref } from '#lib/docs.js';
	import { live } from '#lib/state/live.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';
	import { recheckSession } from '#lib/state/session.svelte.js';

	type Command = { action: 'register-node' | 'revoke-node-key'; node: string };
	type Answered = CommandAccepted & { answer?: NodeKeyIssued };

	interface Pending {
		title: string;
		warning: string;
		confirmLabel: string;
		command: Command;
	}

	const NOT_A_NODE_NAME = 'A node name is one word of lowercase letters, digits and hyphens, such as lab-a.';

	const res = new OwnResource<AccountView>();
	res.rereadOnNodeChanges();
	const keys = $derived(splitKeys(res.data?.keys ?? []));
	const nodeKeyPaging = new Paging('node-keys');
	const nodeKeysShown = $derived(nodeKeyPaging.of(keys.nodes));

	let nodeInput = $state('');
	let pending = $state<Pending | null>(null);
	let sending = $state(false);
	let nodeError = $state('');
	let nodeIssued = $state.raw<NodeKeyIssued | null>(null);

	const registerBlocked = $derived(issueBlocked('register-node', { agent: false, node: nodeIssued !== null }));

	async function send(command: Command) {
		if (sending) return;
		pending = null;
		const blocked = issueBlocked(command.action, { agent: false, node: nodeIssued !== null });
		nodeError = blocked ?? '';
		if (blocked) return;
		sending = true;
		try {
			const done = await postOwn<Answered>(page.url.pathname, command);
			if (command.action === 'register-node') {
				nodeIssued = done.answer ?? null;
				nodeInput = '';
			} else if (nodeIssued?.node === command.node) {
				nodeIssued = null;
			}
			void res.refresh();
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			nodeError = err instanceof OwnFetchError ? err.message : 'The command could not be sent. Check your connection and try again.';
		} finally {
			sending = false;
		}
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

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to add a node and see its key." />

{#if res.data}
	<div class="page">
		<BringMachineOn onsent={() => void res.refresh()} />
		<ContentCard title="Node keys" subtitle="One key per node you host, held by the node. A key is shown once, when it is minted, with the steps that install the node.">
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
				<div class="table-scroll" {@attach fitTable}>
					<table class="data-table">
						<thead>
							<tr><th>Node</th><th>Label</th><th>Created</th><th>Last used</th><th></th></tr>
						</thead>
						<tbody>
							{#each nodeKeysShown.items as k (k.node ?? k.label)}
								<tr>
									<td data-label="Node" class="mono">{k.node ?? '—'}</td>
									<td data-label="Label" class="mono">{k.label}</td>
									<td data-label="Created" class="num">{formatDate(k.created_at)}</td>
									<td data-label="Last used" class="num">{formatTime(keyLastUsed(k, live.keyUses, live.nodeReadings))}</td>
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
				<Pager shown={nodeKeysShown} paging={nodeKeyPaging} label="Pages of node keys" />
				<div class="upgrade">
					<p class="hint">To upgrade a node, run the install command on its machine again when it is not rented:</p>
					<CopyLine text={NODE_INSTALL_COMMAND} />
					<p class="hint">{OLD_NODE_MOVE} <a href={guideHref('connect-a-machine')}>{OLD_NODE_GUIDE}</a>.</p>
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
