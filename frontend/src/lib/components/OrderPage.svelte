<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import type { JobStats, JobStatsPoint } from '#lib/apiTypes.js';
	import { niceCeil, type SeriesPoint } from '#lib/charts.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import JobLogsView from '#lib/components/JobLogsView.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import PhaseChip from '#lib/components/PhaseChip.svelte';
	import ReceiptLine from '#lib/components/ReceiptLine.svelte';
	import SeriesChart from '#lib/components/SeriesChart.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import { fitTable } from '#lib/fitTable.js';
	import { beforeStart, earlierAttempts, exitNotice, fetchingNotice, waitsForNotice } from '#lib/phases.js';
	import { landedOf } from '#lib/liveFold.js';
	import { live as stream } from '#lib/state/live.svelte.js';
	import { formatBytes, formatClock, formatDuration, formatMoney, formatNumber, formatTime } from '#lib/format.js';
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

	onMount(() => {
		void res.load();
		return () => res.dispose();
	});

	const fresh = $derived(res.data ? heardSince(res.data, stream.readings[res.data.order.order]?.points) : []);
	const stats = $derived(res.data ? liveStats(res.data, fresh) : null);
	const readingPaging = new Paging('order-readings');
	const readingsShown = $derived(readingPaging.of(stats?.series ?? []));
	const order = $derived(stats?.order ?? null);
	const live = $derived(order !== null && order.ended_at === null);
	const before = $derived(order ? beforeStart(order) : null);
	const waits = $derived(order ? waitsForNotice(order) : null);
	const fetching = $derived(
		order
			? fetchingNotice(order, stream.fetching[order.order], clock.now, (n) => formatBytes(n), stream.facts.some((f) => f.type === 'InputsFetched' && f.correlationid === order.order))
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
	const cost = $derived(order && live ? costSoFar(order.receipt, order.started_at, null, clock.now) : (stats?.cost ?? 0));
	const domain = $derived({
		from: order?.started_at ? Date.parse(order.started_at) : 0,
		to: order?.ended_at ? Date.parse(order.ended_at) : Math.max(clock.now, Date.parse(stats?.series.at(-1)?.at ?? '') || 0)
	});

	function seriesOf(key: keyof Omit<JobStatsPoint, 'at'>): SeriesPoint[] {
		return (stats?.series ?? []).map((p) => ({ at: p.at, value: p[key] }));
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
			{#if landed}<span class="muted">{formatNumber(landed.count, 0)} {landed.count === 1 ? 'file' : 'files'} landed{landed.bytes > 0 ? `, ${formatBytes(landed.bytes)}` : ''}</span>{/if}
			<span class="muted">queued {formatTime(order.queued_at)}</span>
			{#if order.started_at}<span class="muted">started {formatTime(order.started_at)}</span>{/if}
			{#if order.ended_at}<span class="muted">ended {formatTime(order.ended_at)}</span>{/if}
		</div>
		{#if fetching ?? before?.notice}<p class="reason muted">{fetching ?? before?.notice}</p>{/if}
		{#if waits}<p class="reason muted">{waits}</p>{/if}
		{#if exited}<p class="reason muted">{exited}</p>{/if}
		{#if order.reason && order.outcome !== 'finished'}<p class="reason muted">{order.reason}</p>{/if}
		{#each earlierAttempts(order) as a (a.attempt)}
			<p class="reason muted">Attempt {a.attempt}, {formatTime(a.ended_at)}: {a.reason}. Its node failed it before it started, so it went back to wait for another node; nothing of it was billed.</p>
		{/each}

		<div class="stat-grid">
			<StatTile label="Running time" value={order.started_at ? formatDuration(seconds) : '—'} sub={!order.started_at ? 'not started' : live ? 'running now' : 'from start to end'} live={live && order.phase === 'running'} />
			<StatTile
				label={live ? 'Cost so far' : 'Cost'}
				value={formatMoney(cost, stats.currency)}
				sub={!order.receipt ? 'when placed' : live ? rateNow(order.receipt, !!order.started_at) : `${formatNumber(stats.billed_seconds, 0)} s billed`}
			/>
			<StatTile label="Utilisation" value={some(s.utilisation_pct.avg, pct)} sub={s.utilisation_pct.max !== null ? `average, ${pct(s.utilisation_pct.max)} at most` : before ? 'none before the start' : 'not read'} />
			<StatTile label="Memory" value={some(s.memory_used_bytes.max, formatBytes)} sub={s.memory_total_bytes ? `at most, of ${formatBytes(s.memory_total_bytes)}` : 'at most'} />
		</div>

		<Tabs tabs={[{ id: 'logs', label: 'Logs' }, { id: 'stats', label: 'Stats', count: stats.readings_kept }]} bind:active={tab} label="This order" />

		{#if tab === 'logs'}
			<div id="panel-logs" role="tabpanel" aria-labelledby="tab-logs">
				<ContentCard title="Logs" subtitle="Standard output and error, as the workload wrote them">
					<JobLogsView path={`${page.url.pathname}/logs`} order={order.order} before={before?.logs ?? null} />
				</ContentCard>
			</div>
		{:else}
			<div id="panel-stats" role="tabpanel" aria-labelledby="tab-stats" class="page">
				<ContentCard title="Device" subtitle={stats.readings_kept > 0 ? `${stats.readings_kept} readings${stats.interval_seconds ? `, each point ${stats.interval_seconds} s` : ''}${live ? ', live' : ''}` : 'Read every 5 seconds while the workload runs'}>
					{#if stats.series.length === 0}
						<EmptyState title="No readings" description={before?.readings ?? 'A reading comes every 5 seconds; a workload that ran for less may have none.'} />
					{:else}
						<div class="charts">
							<SeriesChart title="Utilisation" points={seriesOf('utilisation_pct')} {domain} max={100} color={1} format={pct} />
							<SeriesChart title="Memory used" points={seriesOf('memory_used_bytes')} {domain} max={s.memory_total_bytes ?? niceCeil(s.memory_used_bytes.max ?? 0)} color={2} format={formatBytes} />
							<SeriesChart title="Power" points={seriesOf('power_w')} {domain} max={niceCeil(s.power_w.max ?? 0)} color={3} format={watts} />
							<SeriesChart title="Temperature" points={seriesOf('temperature_c')} {domain} max={Math.max(100, niceCeil(s.temperature_c.max ?? 0))} color={4} format={celsius} />
						</div>
					{/if}
				</ContentCard>

				<div class="stat-grid">
					<StatTile label="Power" value={some(s.power_w.avg, watts)} sub={s.power_w.max !== null ? `average, ${watts(s.power_w.max)} at most` : before ? 'none before the start' : 'not read by this device'} />
					<StatTile label="Temperature" value={some(s.temperature_c.max, celsius)} sub="at most" />
					<StatTile label="Energy" value={some(s.energy_j, energy)} sub="used by the device" />
					<StatTile label="Billed" value={`${formatNumber(stats.billed_seconds, 0)} s`} sub={formatMoney(stats.cost, stats.currency)} />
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

	.reason {
		margin: 0;
		font-size: 0.82rem;
	}

	.charts {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 18px;
	}

	.readings summary {
		cursor: pointer;
		font-size: 0.85rem;
		color: var(--color-text-med);
		padding: 4px 0;
	}

	@media (min-width: 900px) {
		.charts {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
