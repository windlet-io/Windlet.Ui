<script lang="ts">
	import { onMount } from 'svelte';
	import type { AccountView } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import HankoProfile from '#lib/components/HankoProfile.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MockAction from '#lib/components/MockAction.svelte';
	import { formatDate, formatTime } from '#lib/format.js';
	import { splitKeys } from '#lib/keys.js';
	import { OwnResource } from '#lib/loader.svelte.js';

	const res = new OwnResource<AccountView>();
	const keys = $derived(splitKeys(res.data?.keys ?? []));

	onMount(() => {
		void res.load();
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Your account holds your agents' keys and your sign-in methods." />

{#if res.data}
	<div class="page">
		<ContentCard title="Agent key" subtitle="The one key your agent holds on Windlet's BEST surface. A new sign-in replaces it. The key itself is a secret and is never shown.">
			{#if keys.agent.length === 0}
				<EmptyState title="No agent yet" description="Ask your agent to sign in to Windlet with the device flow; once approved, its key shows here.">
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
									<td data-label="" class="action"><MockAction label="Revoke" command="revoke-agent" /></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</ContentCard>

		<ContentCard title="Node keys" subtitle="One key per node you registered, held by the node. Never shown.">
			{#if keys.nodes.length === 0}
				<EmptyState title="No node yet" description="A node you register holds a key of its own; it shows here." />
			{:else}
				<div class="table-scroll">
					<table class="data-table">
						<thead>
							<tr><th>Node</th><th>Label</th><th>Created</th><th>Last used</th></tr>
						</thead>
						<tbody>
							{#each keys.nodes as k (k.node ?? k.label)}
								<tr>
									<td data-label="Node" class="mono">{k.node ?? '—'}</td>
									<td data-label="Label" class="mono">{k.label}</td>
									<td data-label="Created" class="num">{formatDate(k.created_at)}</td>
									<td data-label="Last used" class="num">{formatTime(k.last_used_at)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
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

	.action :global(.mock-action) {
		padding: 5px 10px;
		font-size: 0.78rem;
	}
</style>
