<script lang="ts">
	import type { NodeSettings, NodeSettingsSaid } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import CopyLine from '#lib/components/CopyLine.svelte';
	import NodeSettingRow from '#lib/components/NodeSettingRow.svelte';
	import SettingGrid from '#lib/components/SettingGrid.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import { NODE_INSTALL_COMMAND, OLD_NODE_GUIDE, OLD_NODE_MOVE } from '#lib/nodeInstall.js';
	import { guideHref } from '#lib/docs.js';
	import { groupId, pinnedApart, settingNow, settingsNow, settingsOfGroup } from '#lib/nodeSettings.js';

	interface Props {
		settings: NodeSettings | null;
		said: NodeSettingsSaid | null | undefined;
		node: string;
		reporting: boolean;
		onchanged: () => Promise<void>;
	}

	let { settings, said, node, reporting, onchanged }: Props = $props();

	const shown = $derived(settings ? settingsNow(settings, said) : null);
	const tabs = $derived((shown?.groups ?? []).map((g) => ({ id: groupId(g), label: g })));
	let picked = $state<string | null>(null);
	const active = $derived(picked ?? tabs[0]?.id ?? '');
</script>

<ContentCard title="Settings" subtitle="What this node offers and how it behaves, changed from here instead of the machine's env file." info>
	{#if !shown}
		<p class="hint">The settings could not be read just now. Reload the page to try again.</p>
	{:else if !shown.takes_settings && !reporting}
		<p class="hint">This node has not reported its settings yet. They show here once it is up and sending its readings.</p>
	{:else if !shown.takes_settings}
		<div class="notice warning" role="status">
			<strong>This node's build takes no settings from the platform.</strong>
			<p>To upgrade a node, run the install command on its machine again when it is not rented:</p>
		</div>
		<CopyLine text={NODE_INSTALL_COMMAND} />
		<p class="hint">{OLD_NODE_MOVE} <a href={guideHref('connect-a-machine')}>{OLD_NODE_GUIDE}</a>.</p>
	{:else}
		{#if shown.waiting}
			<div class="notice warning" role="status">
				<strong>A change is on its way to this node.</strong>
				<p>The node restarts to take it as soon as it runs no order.</p>
			</div>
		{/if}
		<Tabs {tabs} bind:active={() => active, (id) => (picked = id)} label="Groups of settings" wrap />
		{#each shown.groups as group (group)}
			{@const tab = groupId(group)}
			{@const split = pinnedApart(settingsOfGroup(shown.settings, group))}
			<div id={`panel-${tab}`} class="pane" role="tabpanel" aria-labelledby={`tab-${tab}`} hidden={active !== tab}>
				{#if split.changeable.length > 0}
					<SettingGrid>
						{#each split.changeable as setting (setting.name)}
							<NodeSettingRow {setting} {node} {onchanged} />
						{/each}
					</SettingGrid>
				{/if}
				{#if split.pinned.length > 0}
					<div class="pinned" class:alone={split.changeable.length === 0}>
						<p class="pinned-title">Kept in the machine's env file, so not changed here</p>
						<dl>
							{#each split.pinned as setting (setting.name)}
								<div class="pinned-row">
									<dt title={setting.description}>{setting.label}</dt>
									<dd>{settingNow(setting, setting.value)}</dd>
								</div>
							{/each}
						</dl>
					</div>
				{/if}
			</div>
		{/each}
		<p class="hint">Your agent does the same with get-node-settings and set-node-setting.</p>
	{/if}
</ContentCard>

<style>
	.notice {
		margin-bottom: 10px;
		border: 1px solid;
		border-radius: var(--radius-card, 10px);
		padding: 12px 14px;
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}

	.notice p {
		margin: 4px 0 0;
		color: var(--color-text-hi);
	}

	.notice.warning {
		background: var(--color-warning-bg);
		border-color: var(--color-warning);
		color: var(--color-warning);
	}

	.pane {
		padding-top: 12px;
		min-width: 0;
	}

	.pane[hidden] {
		display: none;
	}

	.pinned {
		margin-top: 14px;
		font-size: 0.85rem;
	}

	.pinned.alone {
		margin-top: 0;
	}

	.pinned-title {
		margin: 0 0 6px;
		color: var(--color-text-lo);
		font-size: 0.78rem;
	}

	.pinned dl {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
		gap: 4px 16px;
	}

	.pinned-row {
		display: flex;
		justify-content: space-between;
		gap: 10px;
		padding: 4px 0;
		border-bottom: 1px solid var(--color-border);
		min-width: 0;
	}

	.pinned dt {
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	.pinned dd {
		margin: 0;
		color: var(--color-text-hi);
		white-space: nowrap;
	}

	.hint {
		margin: 10px 0 0;
		font-size: 0.85rem;
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}
</style>
