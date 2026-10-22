<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { HostOverview } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import MachineCard from '#lib/components/host/MachineCard.svelte';
	import WorkloadTable from '#lib/components/host/WorkloadTable.svelte';
	import { formatHours, formatMoney, formatPercent } from '#lib/format.js';
	import { applyMachineState } from '#lib/hostLive.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { liveUsage, netOf, onlineSeconds, rentedSeconds, sumByCurrency, upsertUsageJob, utilisation } from '#lib/numbers.js';
	import { isLive, upsertBy } from '#lib/phases.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { windletHub } from '#lib/windletHub.js';

	const res = new OwnResource<HostOverview>();
	const root = $derived(`/tenants/${page.params.tenantId}`);

	onMount(() => {
		void res.load();
		const offs = [
			windletHub.on('MachineStateChanged', (m) => {
				if (res.data) res.data = { ...res.data, machines: applyMachineState(res.data.machines, m.machine) };
			}),
			windletHub.on('WorkloadPhaseChanged', (m) => {
				if (res.data && m.role === 'host') res.data = { ...res.data, workloads: upsertBy(res.data.workloads, m.workload, (w) => w.order) };
			}),
			windletHub.on('UsageUpdated', (m) => {
				if (!res.data || m.role !== 'host') return;
				const jobs = upsertUsageJob(res.data.usage.jobs, m.job);
				res.data = { ...res.data, usage: { ...res.data.usage, jobs, totals: sumByCurrency(jobs) } };
			})
		];
		return () => offs.forEach((off) => off());
	});

	const view = $derived.by(() => {
		const d = res.data;
		if (!d) return null;
		const now = new Date(clock.now).toISOString();
		const from = d.usage.from;
		const jobs = d.usage.jobs.map((j) => liveUsage(j, clock.now));
		const online = d.machines.reduce((s, m) => s + onlineSeconds(m.transitions, from, now), 0);
		const rented = rentedSeconds(jobs);
		const gross = sumByCurrency(jobs);
		const up = d.machines.filter((m) => m.state === 'up').length;
		const pending = d.machines.filter((m) => m.state === 'joining').length;
		const live = d.workloads.filter(isLive);
		const recent = d.workloads.filter((w) => !isLive(w));
		const days = from ? Math.max(1, Math.round((clock.now - Date.parse(from)) / 86_400_000)) : 0;
		return { online, rented, gross, up, pending, live, recent, days, feeRate: d.usage.fee_rate };
	});
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see your machines, what runs on them and what you earned." />

{#if res.data && view}
	<div class="page">
		<div class="stat-grid">
			<StatTile
				label="Machines up"
				value={`${view.up} / ${res.data.machines.length}`}
				sub={view.pending > 0 ? `${view.pending} waiting for approval` : 'in Windlet\'s cloud'}
				live={view.up > 0}
			/>
			<StatTile label="Online" value={formatHours(view.online)} sub={view.days ? `last ${view.days} days` : 'no window'} />
			<StatTile label="Rented" value={formatHours(view.rented)} sub="billed time" href={`${root}/host/earnings`} />
			<StatTile label="Utilisation" value={formatPercent(utilisation(view.rented, view.online))} sub="rented ÷ online" />
			<StatTile
				label="Earned"
				value={view.gross.length ? view.gross.map((t) => formatMoney(t.cost, t.currency)).join(' · ') : '—'}
				sub={view.gross.length ? `gross · net ${view.gross.map((t) => formatMoney(netOf(t.cost, view.feeRate), t.currency)).join(' · ')} after ${formatPercent(view.feeRate)} fee` : 'nothing billed yet'}
				href={`${root}/host/earnings`}
			/>
		</div>

		<section>
			<h2 class="section-title">Machines</h2>
			{#if res.data.machines.length === 0}
				<div class="panel">
					<EmptyState title="No machine yet" description="Install best-peer on the machine, then ask your agent to register it with Windlet. It shows here, waiting for your approval on the box." />
				</div>
			{:else}
				<div class="machines">
					{#each res.data.machines as m (m.peer)}
						<MachineCard machine={m} href={`${root}/host/machines/${m.peer}`} />
					{/each}
				</div>
			{/if}
		</section>

		<ContentCard title="Live workloads" subtitle="Clients' jobs on your machines, as they happen">
			{#if view.live.length === 0}
				<EmptyState title="Nothing running" description="A client's job placed on one of your machines appears here the moment it is queued." />
			{:else}
				<WorkloadTable workloads={view.live} machineHref={(peer) => `${root}/host/machines/${peer}`} />
			{/if}
		</ContentCard>

		{#if view.recent.length > 0}
			<ContentCard title="Just ended" subtitle="Since this page opened; the full list is in History">
				<WorkloadTable workloads={view.recent} machineHref={(peer) => `${root}/host/machines/${peer}`} ended />
			</ContentCard>
		{/if}
	</div>
{/if}

<style>
	.machines {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
		gap: 12px;
	}
</style>
