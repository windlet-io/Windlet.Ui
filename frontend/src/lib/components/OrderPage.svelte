<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { machinesHere } from '#lib/state/workspaces.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import type { JobStats, JobStatsPoint } from '#lib/apiTypes.js';
	import { niceCeil, type SeriesPoint } from '#lib/charts.js';
	import ChartGrid from '#lib/components/ChartGrid.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import JobLogsView from '#lib/components/JobLogsView.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import PhaseChip from '#lib/components/PhaseChip.svelte';
	import ReceiptLine from '#lib/components/ReceiptLine.svelte';
	import SeriesChart from '#lib/components/SeriesChart.svelte';
	import TrainingCharts from '#lib/components/TrainingCharts.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import StopOrder from '#lib/components/StopOrder.svelte';
	import { stoppable } from '#lib/stopOrder.js';
	import Tabs from '#lib/components/Tabs.svelte';
	import { fitTable } from '#lib/fitTable.js';
	import { beforeStart, earlierAttempts, exitNotice, readyingNotice, waitsForNotice } from '#lib/phases.js';
	import { landedOf } from '#lib/liveFold.js';
	import { live as stream, quotedNow } from '#lib/state/live.svelte.js';
	import { formatBytes, formatClock, formatDuration, formatMoney, formatNumber, formatTime } from '#lib/format.js';
	import { followOrderLogs } from '#lib/followOrderLogs.svelte.js';
	import { METRICS_PREFIX } from '#lib/metrics.js';
	import { OrderMetrics } from '#lib/metrics.svelte.js';
	import { showsOutput } from '#lib/output.js';
	import OrderRan from '#lib/components/OrderRan.svelte';
	import OutputCard from '#lib/components/OutputCard.svelte';
	import ResultsCard from '#lib/components/ResultsCard.svelte';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { costSoFar, liveSeconds } from '#lib/numbers.js';
	import { heardSince, liveStats, rebaseDue } from '#lib/orderReadings.js';
	import { orderedAs, rateNow } from '#lib/receipt.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';

	const res = new OwnResource<JobStats>();
	res.rereadOnOrderMoves(() => page.params.order ?? null);
	res.rereadOnOrderChanges(() => page.params.order ?? null);
	res.rereadOnMenusWhile(() => res.data?.order.phase === 'queued');

	let tab = $state('logs');

	const metrics = new OrderMetrics(() => `${page.url.pathname}/logs`, () => `${page.url.pathname}/training`);
	followOrderLogs(metrics.logs, () => page.params.order ?? '');
	$effect(() => {
		void res.data;
		void stream.opened;
		untrack(() => void metrics.resume(stream.orderLogs[page.params.order ?? '']));
	});
	const lastStep = $derived(metrics.read.points.at(-1)?.step ?? null);

	onMount(() => {
		void res.load();
		return () => {
			res.dispose();
			metrics.dispose();
		};
	});

	const fresh = $derived(res.data ? heardSince(res.data, stream.readings[res.data.order.order]?.points) : []);
	const stats = $derived(res.data ? liveStats(res.data, fresh) : null);
	const readingPaging = new Paging('order-readings');
	const readingsShown = $derived(readingPaging.of(stats?.series ?? []));
	const order = $derived(stats?.order ?? null);
	const tabs = $derived([
		{ id: 'logs', label: 'Logs' },
		...(metrics.read.names.length > 0 || metrics.keptError ? [{ id: 'training', label: 'Training', count: metrics.read.points.length }] : []),
		{ id: 'stats', label: 'Stats', count: stats?.readings_kept ?? 0 }
	]);
	const shownTab = $derived(tabs.some((t) => t.id === tab) ? tab : 'logs');
	const live = $derived(order !== null && order.ended_at === null);
	const before = $derived(order ? beforeStart(order) : null);
	const waits = $derived(order ? waitsForNotice(order) : null);
	const fetching = $derived(
		order
			? readyingNotice(order, stream.fetching[order.order], stream.pulls[order.order], clock.now, (n) => formatBytes(n), (s) => formatDuration(s), {
					pulled: stream.facts.some((f) => f.type === 'ImagePulled' && f.correlationid === order.order),
					fetched: stream.facts.some((f) => f.type === 'InputsFetched' && f.correlationid === order.order)
				})
			: null
	);
	const exited = $derived(order ? exitNotice(order) : null);
	const landed = $derived(order?.land ? landedOf(order, stream.facts) : null);

	let askedAfter: string | undefined;
	$effect(() => {
		if (!rebaseDue(fresh, askedAfter)) return;
		askedAfter = fresh.at(-1)?.at;
		untrack(() => void res.refresh());
	});

	const seconds = $derived(order?.started_at ? liveSeconds(order.started_at, order.ended_at, clock.now) : 0);
	const quoted = $derived(quotedNow());
	const cost = $derived(order && live ? costSoFar(order.receipt, order.started_at, null, clock.now) : (stats?.cost ?? 0));
	const domain = $derived({
		from: order?.started_at ? Date.parse(order.started_at) : 0,
		to: order?.ended_at ? Date.parse(order.ended_at) : Math.max(clock.now, Date.parse(stats?.series.at(-1)?.at ?? '') || 0)
	});

	function seriesOf(key: keyof Omit<JobStatsPoint, 'at'>): SeriesPoint[] {
		return (stats?.series ?? []).map((p) => ({ x: Date.parse(p.at), value: p[key] }));
	}

	const pct = (v: number) => `${formatNumber(v, 0)}%`;
	const watts = (v: number) => `${formatNumber(v, 0)} W`;
	const celsius = (v: number) => `${formatNumber(v, 0)} °C`;
	const energy = (j: number) => (j >= 3_600_000 ? `${formatNumber(j / 3_600_000, 2)} kWh` : `${formatNumber(j / 3600, 1)} Wh`);
	const some = (v: number | null | undefined, f: (n: number) => string) => (v === null || v === undefined ? '—' : f(v));
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} />

{#if stats && order}
	{@const s = stats.summary}
	<div class="page">
		<div class="head">
			<PhaseChip phase={order.phase} outcome={order.outcome} />
			<span class="mono">{orderedAs(order) ?? '—'}</span>
			{#if order.receipt && !('size' in order.receipt)}<span><ReceiptLine receipt={order.receipt} /></span>{/if}
			{#if order.receipt?.disk_bytes}<span class="muted">{formatBytes(order.receipt.disk_bytes)} disk</span>{/if}
			{#if landed}<span class="muted">{formatNumber(landed.count, 0)} {landed.count === 1 ? 'file' : 'files'} landed{landed.own ? " in your team's store" : ''}{landed.bytes > 0 ? `, ${formatBytes(landed.bytes)}` : ''}</span>{/if}
			<span class="muted">queued {formatTime(order.queued_at)}</span>
			{#if order.started_at}<span class="muted">started {formatTime(order.started_at)}</span>{/if}
			{#if order.ended_at}<span class="muted">ended {formatTime(order.ended_at)}</span>{/if}
			{#if stoppable(order) && page.params.accountId}<span class="stop"><StopOrder accountId={page.params.accountId} {order} /></span>{/if}
		</div>
		<OrderRan {order} accountId={page.params.accountId ?? ''} />
		{#if fetching ?? before?.notice}<p class="reason muted">{fetching ?? before?.notice}</p>{/if}
		{#if waits}<p class="reason muted">{waits}</p>{/if}
		{#if order.landed_store}<p class="reason muted wrap">Landed files are kept in your team's own store, which Windlet cannot read: under <span class="mono">{order.landed_store.prefix}</span> in <span class="mono">{order.landed_store.url}</span>. Read them there with your team's key.</p>{/if}
		{#if exited}<p class="reason muted">{exited}</p>{/if}
		{#if order.reason && order.outcome !== 'finished'}<p class="reason muted">{order.reason}</p>{/if}
		{#each earlierAttempts(order) as a (a.attempt)}
			<p class="reason muted">Attempt {a.attempt}, {formatTime(a.ended_at)}: {a.reason}. Its node failed it before it started, so it went back to wait for another node; nothing of it was billed.</p>
		{/each}

		<div class="stat-grid">
			<StatTile label="Running time" value={order.started_at ? formatDuration(seconds) : '—'} sub={!order.started_at ? 'not started' : live ? 'running now' : 'from start to end'} live={live && order.phase === 'running'} />
			{#if quoted}
				<StatTile
					label={live ? 'Cost so far' : 'Cost'}
					value={formatMoney(cost, stats.currency)}
					sub={!order.receipt ? 'when placed' : live ? rateNow(order.receipt, !!order.started_at, machinesHere(page.url.pathname)) : `${formatNumber(stats.billed_seconds, 0)} s billed`}
				/>
			{/if}
			<StatTile label="Utilisation" value={some(s.utilisation_pct.avg, pct)} sub={s.utilisation_pct.max !== null ? `average, ${pct(s.utilisation_pct.max)} at most` : before ? 'none before the start' : 'not read'} />
			<StatTile label="Memory" value={some(s.memory_used_bytes.max, formatBytes)} sub={s.memory_total_bytes ? `at most, of ${formatBytes(s.memory_total_bytes)}` : 'at most'} />
		</div>

		{#if showsOutput(order.output_state)}
			<OutputCard path={`${page.url.pathname}/output`} order={order.order} outputState={order.output_state!} modelsHref={`${accountHref(page.params.accountId ?? '', 'playground')}?model=${encodeURIComponent(order.order)}#models`} storagePath={accountHref(page.params.accountId ?? '', 'storage')} />
		{/if}

		<ResultsCard path={page.url.pathname} accountId={page.params.accountId ?? ''} order={order.order} outputState={order.output_state ?? null} setAt={order.results_set_at ?? null} ended={order.phase === 'ended'} />

		<Tabs {tabs} bind:active={tab} label="This order" />

		{#if shownTab === 'logs'}
			<div id="panel-logs" role="tabpanel" aria-labelledby="tab-logs">
				<ContentCard title="Logs" subtitle="Standard output and error, as the workload wrote them" info>
					<JobLogsView path={`${page.url.pathname}/logs`} order={order.order} before={before?.logs ?? null} />
				</ContentCard>
			</div>
		{:else if shownTab === 'training'}
			<div id="panel-training" role="tabpanel" aria-labelledby="tab-training">
				<ContentCard title="Training" subtitle={`By step, from the ${METRICS_PREFIX.trim()} lines on its standard output${lastStep !== null ? `, to step ${formatNumber(lastStep, 0)}` : ''}${live ? ', live' : ''}`}>
					{#if metrics.logs.error || metrics.keptError}
						<p class="reason muted" role="status">
							{metrics.logs.error || metrics.keptError}
							{#if metrics.logs.stopped || metrics.keptError}<button class="btn-secondary small" type="button" onclick={() => void metrics.resume(stream.orderLogs[order.order])}>Try again</button>{/if}
						</p>
					{/if}
					<TrainingCharts read={metrics.read} measures={stats.measures ?? []} keptUntil={metrics.keptUntil} />
				</ContentCard>
			</div>
		{:else}
			<div id="panel-stats" role="tabpanel" aria-labelledby="tab-stats" class="page">
				<ContentCard title="Device" subtitle={stats.readings_kept > 0 ? `${stats.readings_kept} readings${stats.interval_seconds ? `, each point ${stats.interval_seconds} s` : ''}${live ? ', live' : ''}` : 'Read every 5 seconds while the workload runs'}>
					{#if stats.series.length === 0}
						<EmptyState title="No readings" description={before?.readings ?? 'A reading comes every 5 seconds; a workload that ran for less may have none.'} />
					{:else}
						<ChartGrid>
							<SeriesChart title="Utilisation" series={[{ label: 'Utilisation', points: seriesOf('utilisation_pct'), color: 1 }]} {domain} range={{ min: 0, max: 100 }} format={pct} />
							<SeriesChart title="Memory used" series={[{ label: 'Memory used', points: seriesOf('memory_used_bytes'), color: 2 }]} {domain} range={{ min: 0, max: s.memory_total_bytes ?? niceCeil(s.memory_used_bytes.max ?? 0) }} format={formatBytes} />
							<SeriesChart title="Power" series={[{ label: 'Power', points: seriesOf('power_w'), color: 3 }]} {domain} range={{ min: 0, max: niceCeil(s.power_w.max ?? 0) }} format={watts} />
							<SeriesChart title="Temperature" series={[{ label: 'Temperature', points: seriesOf('temperature_c'), color: 4 }]} {domain} range={{ min: 0, max: Math.max(100, niceCeil(s.temperature_c.max ?? 0)) }} format={celsius} />
						</ChartGrid>
					{/if}
				</ContentCard>

				<div class="stat-grid">
					<StatTile label="Power" value={some(s.power_w.avg, watts)} sub={s.power_w.max !== null ? `average, ${watts(s.power_w.max)} at most` : before ? 'none before the start' : 'not read by this device'} />
					<StatTile label="Temperature" value={some(s.temperature_c.max, celsius)} sub="at most" />
					<StatTile label="Energy" value={some(s.energy_j, energy)} sub="used by the device" />
					{#if quoted}<StatTile label="Billed" value={`${formatNumber(stats.billed_seconds, 0)} s`} sub={formatMoney(stats.cost, stats.currency)} />{:else}<StatTile label="Metered" value={`${formatNumber(stats.billed_seconds, 0)} s`} sub={stream.charged === false ? 'no charge' : 'seconds run'} />{/if}
				</div>

				{#if stats.series.length > 0}
					<details class="readings">
						<summary>Readings as a table</summary>
						<div class="table-scroll" {@attach fitTable}>
							<table class="data-table">
								<thead><tr><th>At</th><th class="right">Utilisation</th><th class="right">Memory</th><th class="right">Power</th><th class="right">Temperature</th></tr></thead>
								<tbody>
									{#each readingsShown.items as p (p.at)}
										<tr>
											<td data-label="At" class="num">{formatClock(p.at)}</td>
											<td data-label="Utilisation" class="num right">{some(p.utilisation_pct, pct)}</td>
											<td data-label="Memory" class="num right">{some(p.memory_used_bytes, formatBytes)}</td>
											<td data-label="Power" class="num right">{some(p.power_w, watts)}</td>
											<td data-label="Temperature" class="num right">{some(p.temperature_c, celsius)}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
						<Pager shown={readingsShown} paging={readingPaging} label="Pages of readings" />
					</details>
				{/if}
			</div>
		{/if}
	</div>
{/if}

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
		font-size: 0.85rem;
	}

	.stop {
		margin-left: auto;
	}

	.reason {
		margin: 0;
		font-size: 0.82rem;
	}

	.wrap {
		overflow-wrap: anywhere;
	}

	.small {
		margin-left: 8px;
		padding: 3px 8px;
		font-size: 0.75rem;
	}

	.readings summary {
		cursor: pointer;
		font-size: 0.85rem;
		color: var(--color-text-med);
		padding: 4px 0;
	}
</style>
