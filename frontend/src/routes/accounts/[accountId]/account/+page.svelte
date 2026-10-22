<script lang="ts">
	import { onMount } from 'svelte';
	import type { AccountView } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import HankoProfile from '#lib/components/HankoProfile.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MockAction from '#lib/components/MockAction.svelte';
	import { formatDate, formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';

	const res = new OwnResource<AccountView>();

	onMount(() => {
		void res.load();
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Your account holds your agents' keys and your sign-in methods." />

{#if res.data}
	<div class="page">
		<ContentCard title="Agent keys" subtitle="The keys your agents hold on Windlet's BEST surface. The key itself is a secret and is never shown.">
			{#if res.data.keys.length === 0}
				<EmptyState title="No agent yet" description="Ask your agent to sign in to Windlet; it gives you a short code to approve, and its key shows here." />
			{:else}
				<div class="table-scroll">
					<table class="data-table">
						<thead>
							<tr><th>Label</th><th>Created</th><th>Last used</th><th></th></tr>
						</thead>
						<tbody>
							{#each res.data.keys as k (k.label)}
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

		<ContentCard title="Sign-in methods" subtitle="Passkeys and email addresses for this account">
			<HankoProfile />
		</ContentCard>

		<ContentCard title="Account">
			<dl class="facts">
				<dt>Account</dt>
				<dd class="mono">{res.data.account_id}</dd>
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
