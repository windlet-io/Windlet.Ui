<script lang="ts">
	import { onMount } from 'svelte';
	import type { WorkspaceDirectory } from '#lib/apiTypes.js';
	import { directoryName, providerName } from '#lib/directory.js';
	import { formatDate } from '#lib/format.js';
	import { directory, loadOffered } from '#lib/state/directory.svelte.js';
	import ContentCard from './ContentCard.svelte';
	import DirectoryButton from './DirectoryButton.svelte';

	interface Props {
		workspace: string;
		connected: WorkspaceDirectory | null;
		owner: boolean;
		busy: boolean;
		ondisconnect: () => void;
	}

	let { workspace, connected, owner, busy, ondisconnect }: Props = $props();

	onMount(() => void loadOffered());
</script>

{#if connected}
	<ContentCard
		title="Company sign-in"
		subtitle="Anyone of this directory who signs in is a member, with no invitation, and these pages open to nobody else. Agents' keys keep working: when someone leaves the company, remove them above, which ends their agents' access too."
		info
	>
		<div class="row">
			<div class="what">
				<span class="name">{directoryName(connected.provider)}</span>
				<span class="sub">{connected.id}{connected.connected_at ? ` · since ${formatDate(connected.connected_at)}` : ''}</span>
			</div>
			{#if owner}<button type="button" class="btn-secondary danger" disabled={busy} onclick={ondisconnect}>Disconnect…</button>{/if}
		</div>
	</ContentCard>
{:else if owner && directory.offered.length > 0}
	<ContentCard
		title="Company sign-in"
		subtitle="Connect your company's directory by signing in to it once. From then on this workspace opens only to people signed in with it, you included, and anyone of it who signs in is a member. People already here sign in with it as the account they have."
		info
	>
		<div class="buttons">
			{#each directory.offered as provider (provider)}
				<DirectoryButton {provider} {workspace} intent="connect" label={`Connect ${providerName(provider)}`} />
			{/each}
		</div>
	</ContentCard>
{/if}

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.what {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.name {
		font-size: 0.9rem;
	}

	.sub {
		font-size: 0.78rem;
		color: var(--color-text-lo);
		overflow-wrap: anywhere;
	}

	.danger {
		color: var(--color-danger);
	}

	.buttons {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 8px;
	}
</style>
