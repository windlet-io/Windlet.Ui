<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { NodeDetail } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import DeviceTable from '#lib/components/DeviceTable.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import NodeSettingsCard from '#lib/components/NodeSettingsCard.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import WorkloadTable from '#lib/components/WorkloadTable.svelte';
	import { formatDate, formatTime } from '#lib/format.js';
	import { accountHref } from '#lib/navItems.js';
	import { machineOutputs, OUTPUT_LABEL, OUTPUT_MOVES } from '#lib/output.js';
	import { imageName } from '#lib/orderRows.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { factsSince, foldNodeWorkloads, layNodeStates, PLACED } from '#lib/liveFold.js';
	import { layNodeReadings } from '#lib/nodeReadings.js';
	import TrainPanel from '#lib/components/TrainPanel.svelte';
	import { cardModels, cardsOf, heldText, IDLE_NOTICE, idleSince, nodeBadge, nodeDetails, ordersBlocked, shortBuild } from '#lib/nodes.js';
	import { endedNewestFirst, isLive } from '#lib/phases.js';
	import { live as liveFacts } from '#lib/state/live.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';

	const res = new OwnResource<NodeDetail>();
	res.rereadOnRunEdges();
	res.rereadOnNodeChanges();
	res.rereadOnFacts(OUTPUT_MOVES);
	res.rereadOnFacts(PLACED);

	onMount(() => {
		void res.load();
	});

	const node = $derived(res.data ? (layNodeReadings(layNodeStates([res.data.node], liveFacts.nodes), liveFacts.nodeReadings, res.askedTold)[0] ?? res.data.node) : null);
	const workloads = $derived(res.data ? foldNodeWorkloads(res.data.workloads, factsSince(liveFacts.facts, res.readAt), res.data.node.name) : []);
	const live = $derived(workloads.filter(isLive));
	const ended = $derived(endedNewestFirst(workloads));
	const workloadPaging = new Paging('node-workloads');
	const workloadsShown = $derived(workloadPaging.of([...live, ...ended]));
	const cards = $derived(cardsOf(node?.devices ?? []));
	const outputs = $derived(machineOutputs(workloads));
	const outputPaging = new Paging('node-outputs');
	const outputsShown = $derived(outputPaging.of(outputs));
	const orderHref = (order: string) => accountHref(page.params.accountId ?? '', `orders/${order}`);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} />

{#if res.data && node}
	{@const n = node}
	{@const badge = nodeBadge(n)}
	{@const blocked = ordersBlocked(n)}
	<div class="page">
		{#if badge.held && n.held}
			<div class="notice danger" role="alert">
				<strong>No order is placed on this node.</strong>
				<p>{n.held}</p>
			</div>
		{:else if badge.draining}
			<div class="notice warning" role="status">
				<strong>Upgrading itself.</strong>
				<p>No new order is placed on this node while it drains; the ones it runs end first, then it restarts on the newer build and takes orders again.</p>
			</div>
		{/if}
		{#if idleSince(n)}
			<div class="notice warning" role="status">
				<strong>Idle since {formatTime(idleSince(n))}.</strong>
				<p>{IDLE_NOTICE}</p>
			</div>
		{/if}
		<div class="stat-grid">
			<StatTile label="State" value={badge.label} sub={`${badge.closed ? 'closed to orders, ' : ''}${n.observed_at ? `seen ${formatTime(n.observed_at)}` : 'not heard yet'}`} live={badge.live} />
			{#if blocked}
				<StatTile label="Cards for orders" value="—" sub={blocked} />
			{:else}
				<StatTile label="Cards for orders" value={`${cards.cards - cards.held} / ${cards.cards}`} sub={heldText(cards.held)} />
			{/if}
			<StatTile label="Orders live" value={String(live.length)} sub="on this machine now" live={live.length > 0} />
		</div>
		<p class="details">{nodeDetails(n, formatDate).join(' · ')}</p>
		{#if n.build && n.wanted_build && n.build !== n.wanted_build && n.status !== 'retired'}
			<p class="details">A newer build of the node is out, <span class="mono">{shortBuild(n.wanted_build)}</span>; this machine runs <span class="mono">{shortBuild(n.build)}</span>. It upgrades itself once idle when your account's node upgrades are automatic; else run the install command again on it.</p>
		{/if}
		{#if n.failed_build}
			<p class="failed">The build <span class="mono">{shortBuild(n.failed_build)}</span> did not come up on this host, so its installer put the node's build back; that build is never installed here again.</p>
		{/if}

		<ContentCard title="Orders on this machine" subtitle="Live first, then ended; open one of yours for its logs, stats and output" info>
			{#if live.length === 0 && ended.length === 0}
				<EmptyState title="Nothing has run here" description="An order placed on this machine shows here, from placed to ended." />
			{:else}
				<WorkloadTable workloads={workloadsShown.items} {orderHref} />
				<Pager shown={workloadsShown} paging={workloadPaging} label="Pages of orders" />
			{/if}
		</ContentCard>

		{#if !blocked && cardModels(n).length > 0}
			<ContentCard title="Train on this machine" subtitle="A ready job with its settings, on a card of this machine's model. An order is by a card's model, so it takes the first free card of that model on any machine here." info collapsible startFolded>
				<TrainPanel accountId={page.params.accountId ?? ''} on={cardModels(n)} nested />
			</ContentCard>
		{/if}

		{#if outputs.length > 0}
			<ContentCard title="Outputs" subtitle="What your orders here left in /output, the newest first; open one for its files" info>
				<div class="outputs">
					{#each outputsShown.items as o (o.order)}
						{@const st = OUTPUT_LABEL[o.output_state]}
						<a class="output" href={`${orderHref(o.order)}`}>
							<span class="out-what mono">{imageName(o.image) ?? o.order.slice(0, 8)}</span>
							<span class="out-meta muted"><span class="mono">{o.order.slice(0, 8)}</span>{#if o.ended_at}{` · ended ${formatTime(o.ended_at)}`}{/if}</span>
							<span class="status-line {st.tone}"><span class="status-dot {st.tone}"></span>{st.label}</span>
						</a>
					{/each}
				</div>
				<Pager shown={outputsShown} paging={outputPaging} label="Pages of outputs" />
			</ContentCard>
		{/if}

		<ContentCard title="Devices" subtitle={`${n.devices.length} on ${n.name}`}>
			<DeviceTable devices={n.devices} />
		</ContentCard>

		{#if n.status !== 'retired'}
			<NodeSettingsCard settings={res.data.settings ?? null} said={n.settings_said} node={n.name} reporting={n.state === 'up' && n.observed_at !== null} onchanged={() => res.refresh()} />
		{/if}

	</div>
{/if}

<style>
	.notice {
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

	.notice.danger {
		background: var(--color-danger-bg);
		border-color: var(--color-danger);
		color: var(--color-danger);
	}

	.notice.warning {
		background: var(--color-warning-bg);
		border-color: var(--color-warning);
		color: var(--color-warning);
	}

	.failed,
	.details {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	.details {
		font-size: 0.78rem;
		color: var(--color-text-lo);
	}

	.outputs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
		gap: 10px;
	}

	.output {
		min-height: 44px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 10px 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--color-surface-tint);
		color: var(--color-text-hi);
		text-decoration: none;
		transition:
			border-color 0.15s ease,
			background 0.15s ease;
	}

	.output:hover,
	.output:focus-visible {
		border-color: var(--color-row-active-border);
		background: var(--color-row-hover-bg);
	}

	.output:hover .out-what {
		color: var(--color-accent);
	}

	.out-what {
		font-weight: 600;
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}

	.out-meta {
		font-size: 0.74rem;
	}
</style>
