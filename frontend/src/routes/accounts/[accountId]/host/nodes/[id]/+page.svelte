<script lang="ts">
	import { onMount } from 'svelte';
	import type { NodeDetail } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import DeviceTable from '#lib/components/DeviceTable.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { fitTable } from '#lib/fitTable.js';
	import LoadState from '#lib/components/LoadState.svelte';
	import NodeSettingsCard from '#lib/components/NodeSettingsCard.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import WorkloadTable from '#lib/components/WorkloadTable.svelte';
	import { formatDate, formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { factsSince, foldNodeWorkloads, layNodeStates } from '#lib/liveFold.js';
	import { layNodeReadings } from '#lib/nodeReadings.js';
	import { deviceSizes, FLOOR_FIXES, FLOOR_LABELS, floorRows, floorsMissed, floorsShown, IDLE_NOTICE, idleSince, nodeBadge, shortBuild } from '#lib/nodes.js';
	import { formatBytes } from '#lib/format.js';
	import { endedNewestFirst, isLive } from '#lib/phases.js';
	import { live as liveFacts } from '#lib/state/live.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';

	const res = new OwnResource<NodeDetail>();
	res.rereadOnRunEdges();
	res.rereadOnNodeChanges();

	onMount(() => {
		void res.load();
	});

	const node = $derived(res.data ? (layNodeReadings(layNodeStates([res.data.node], liveFacts.nodes), liveFacts.nodeReadings, res.askedTold)[0] ?? res.data.node) : null);
	const workloads = $derived(res.data ? foldNodeWorkloads(res.data.workloads, factsSince(liveFacts.facts, res.readAt), res.data.node.name) : []);
	const live = $derived(workloads.filter(isLive));
	const ended = $derived(endedNewestFirst(workloads));
	const workloadPaging = new Paging('node-workloads');
	const workloadsShown = $derived(workloadPaging.of([...live, ...ended]));
	const gpus = $derived((node?.devices ?? []).filter((d) => d.compute.some((c) => c.api !== 'cpu')));
	const free = $derived(gpus.filter((d) => d.availability?.state !== 'busy').length);
	const floors = $derived(node ? floorRows(node) : []);
	const floorColumns = $derived(floorsShown(floors));
	const missed = $derived(floorsMissed(floors));
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} />

{#if res.data && node}
	{@const n = node}
	{@const badge = nodeBadge(n)}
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
			<StatTile label="Registered" value={formatDate(n.registered_at)} sub={n.driver ? `driver ${n.driver}` : 'no driver reported'} />
			{#if badge.noOrders}
				<StatTile label="GPUs free" value="—" sub={badge.noOrders} />
			{:else}
				<StatTile label="GPUs free" value={`${free} / ${gpus.length}`} sub="not held by the owner" />
			{/if}
			<StatTile label="Workloads live" value={String(live.length)} sub="on this node now" live={live.length > 0} />
			<StatTile label="Build" value={shortBuild(n.build) ?? '—'} sub={n.contract == null ? 'not reported' : `contract ${n.contract}${badge.held ? ', older than the platform serves' : ''}`} />
		</div>
		{#if n.failed_build}
			<p class="failed">The build <span class="mono">{shortBuild(n.failed_build)}</span> did not come up on this host, so its installer put the node's build back; that build is never installed here again.</p>
		{/if}

		<ContentCard title="Devices" subtitle={`${n.devices.length} on ${n.name}`}>
			<DeviceTable devices={n.devices} />
		</ContentCard>

		{#if deviceSizes(n).length > 0}
			{@const sizes = deviceSizes(n)}
			<ContentCard title="Sizes" subtitle="What each device runs as, and what the next size needs" info>
				<ul class="sizes">
					{#each sizes as s (s.device)}
						<li>
							<span class="mono">{s.device}</span> · {s.name}:
							{#if s.sellsAs}runs as <strong>{s.sellsAs}</strong>{:else}runs no size{/if}{#if s.next}{#if s.stops.length > 0}; not {s.next}, which needs {s.stops.join('; ')}{/if}{:else}, the largest on the menu{/if}
						</li>
					{/each}
				</ul>
			</ContentCard>
		{/if}

		{#if floors.length > 0 && floorColumns.length > 0}
			<ContentCard title="Floors" subtitle="What each size asks of this node, against what it has now. A size it misses is not offered here until it meets it." info>
				<p class="figures">
					Pulls images up to <strong>{n.image_bound_bytes == null ? 'no bound said' : formatBytes(n.image_bound_bytes)}</strong> (WINDLET_IMAGE_BOUND) with
					<strong>{n.image_room_bytes == null ? 'no room said' : formatBytes(n.image_room_bytes)}</strong> free for them;
					link <strong>{n.download_bytes_per_second == null ? 'not measured' : `${formatBytes(n.download_bytes_per_second)}/s`}</strong>{#if n.download_measured_at}, measured {formatTime(n.download_measured_at)}{/if}.
				</p>
				<div class="table-scroll" {@attach fitTable}>
					<table class="data-table">
						<thead>
							<tr>
								<th>Size</th>
								{#each floorColumns as f (f)}<th>{FLOOR_LABELS[f]}</th>{/each}
								<th>Floors met</th>
							</tr>
						</thead>
						<tbody>
							{#each floors as row (row.size)}
								<tr>
									<td data-label="Size"><strong>{row.size}</strong></td>
									{#each floorColumns as f (f)}
										{@const cell = row.cells[f]}
										<td data-label={FLOOR_LABELS[f]} class="num">
											{#if cell}
												<span class="status-line {cell.met ? 'success' : 'danger'}"><span class="status-dot {cell.met ? 'success' : 'danger'}"></span>{cell.text}</span>
											{:else}
												<span class="muted">no floor</span>
											{/if}
										</td>
									{/each}
									<td data-label="Floors met">{row.met ? 'Yes' : 'No'}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				{#if missed.length > 0}
					<ul class="fixes">
						{#each missed as f (f)}<li><strong>{FLOOR_LABELS[f]}.</strong> {FLOOR_FIXES[f]}</li>{/each}
					</ul>
				{/if}
				<p class="hint">The floors are the platform's, the same for every host. Your agent reads them with get-node (floors); a running workload's image is not counted against the room it fills.</p>
			</ContentCard>
		{/if}

		{#if n.status !== 'retired'}
			<NodeSettingsCard settings={res.data.settings ?? null} said={n.settings_said} node={n.name} reporting={n.state === 'up' && n.observed_at !== null} onchanged={() => res.refresh()} />
		{/if}

		<ContentCard title="Workloads on this node" subtitle="Live first, as the platform places them" info>
			{#if live.length === 0 && ended.length === 0}
				<EmptyState title="Nothing has run here" description="A workload placed on this node shows up here, from queued to ended." />
			{:else}
				<WorkloadTable workloads={workloadsShown.items} />
				<Pager shown={workloadsShown} paging={workloadPaging} label="Pages of workloads" />
			{/if}
		</ContentCard>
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

	.failed {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	.figures,
	.hint {
		margin: 0 0 10px;
		font-size: 0.85rem;
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	.hint {
		margin: 10px 0 0;
	}

	.fixes {
		margin: 10px 0 0;
		padding-left: 18px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}

	.sizes {
		margin: 0;
		padding-left: 18px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}
</style>
