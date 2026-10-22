<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { MachineDetail } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import CopyLine from '#lib/components/CopyLine.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import DeviceTable from '#lib/components/host/DeviceTable.svelte';
	import UsageTable from '#lib/components/host/UsageTable.svelte';
	import WorkloadTable from '#lib/components/host/WorkloadTable.svelte';
	import { formatHours, formatMoney, formatPercent, formatTime } from '#lib/format.js';
	import { applyMachineState, approveLine } from '#lib/hostLive.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { liveUsage, onlineSeconds, rentedSeconds, sumByCurrency, upsertUsageJob, utilisation } from '#lib/numbers.js';
	import { isLive, upsertBy } from '#lib/phases.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { windletHub } from '#lib/windletHub.js';

	const res = new OwnResource<MachineDetail>();
	const peer = $derived(page.params.id ?? '');

	onMount(() => {
		void res.load();
		const offs = [
			windletHub.on('MachineStateChanged', (m) => {
				if (!res.data || m.machine.peer !== res.data.machine.peer) return;
				const [machine] = applyMachineState([res.data.machine], m.machine);
				if (machine) res.data = { ...res.data, machine };
			}),
			windletHub.on('WorkloadPhaseChanged', (m) => {
				if (!res.data || m.role !== 'host' || m.workload.peer !== res.data.machine.peer) return;
				res.data = { ...res.data, workloads: upsertBy(res.data.workloads, m.workload, (w) => w.order) };
			}),
			windletHub.on('UsageUpdated', (m) => {
				if (!res.data || m.role !== 'host' || m.job.peer !== res.data.machine.peer) return;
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
		const jobs = d.usage.jobs.filter((j) => j.peer === d.machine.peer).map((j) => liveUsage(j, clock.now));
		const online = onlineSeconds(d.machine.transitions, d.usage.from, now);
		const rented = rentedSeconds(jobs);
		return {
			jobs: [...jobs].sort((a, b) => b.started.localeCompare(a.started)),
			online,
			rented,
			gross: sumByCurrency(jobs),
			live: d.workloads.filter(isLive),
			ended: d.workloads.filter((w) => !isLive(w))
		};
	});

	const stateLabel = $derived(
		res.data ? (res.data.machine.state === 'up' ? 'Up' : res.data.machine.state === 'joining' ? 'Pending approval' : 'Unreachable') : ''
	);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} />

{#if res.data && view}
	{@const m = res.data.machine}
	<div class="page">
		<div class="stat-grid">
			<StatTile label="State" value={stateLabel} sub={`seen ${formatTime(m.observed_at)}`} live={m.state === 'up'} />
			<StatTile label="Online" value={formatHours(view.online)} sub="in the window" />
			<StatTile label="Rented" value={formatHours(view.rented)} sub="billed time" />
			<StatTile label="Utilisation" value={formatPercent(utilisation(view.rented, view.online))} sub="rented ÷ online" />
			<StatTile label="Gross" value={view.gross.length ? view.gross.map((t) => formatMoney(t.cost, t.currency)).join(' · ') : '—'} sub="on this machine" />
		</div>

		{#if m.state === 'joining' && m.approve_code}
			<section class="callout-warning" aria-labelledby="approve-title">
				<h2 id="approve-title" class="callout-header">Approve Windlet's cloud on {peer}</h2>
				<p class="step">Your agent registered this machine. Windlet's cloud signed in to it and is waiting for you. On the machine, run:</p>
				<CopyLine text={approveLine(m.approve_code)} />
				<p class="step muted">
					The code lasts ten minutes. Add <code>--accelerators-only</code> to keep Windlet's jobs off the host CPU. The machine turns Up here as soon as it
					answers.
				</p>
			</section>
		{/if}

		<ContentCard title="Devices" subtitle={`${m.devices.length} on ${m.peer} · driver ${m.driver ?? 'none'} · cloud ${m.cloud}`}>
			<DeviceTable devices={m.devices} />
		</ContentCard>

		<ContentCard title="Workloads on this machine" subtitle="Live, as the cloud places them">
			{#if view.live.length === 0 && view.ended.length === 0}
				<EmptyState title="Nothing running here" description="A client's job placed on this machine shows up here, from queued to ended." />
			{:else}
				<WorkloadTable workloads={[...view.live, ...view.ended]} showMachine={false} />
			{/if}
		</ContentCard>

		<ContentCard title="Billed on this machine" subtitle="Each job by size, as usage records it">
			{#if view.jobs.length === 0}
				<EmptyState title="Nothing billed yet" />
			{:else}
				<UsageTable jobs={view.jobs} showHolder />
			{/if}
		</ContentCard>
	</div>
{/if}

<style>
	.step {
		margin: 0;
		font-size: 0.85rem;
		line-height: 1.5;
		color: var(--color-text-med);
	}

	h2.callout-header {
		margin: 0;
	}
</style>
