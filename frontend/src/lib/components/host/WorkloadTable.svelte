<script lang="ts">
	import type { Workload } from '#lib/apiTypes.js';
	import { formatDuration, formatMoney, formatPrice, formatTime } from '#lib/format.js';
	import { costSoFar, liveSeconds } from '#lib/numbers.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import PhaseChip from '../PhaseChip.svelte';

	interface Props {
		workloads: Workload[];
		machineHref?: (peer: string) => string;
		showMachine?: boolean;
		ended?: boolean;
	}

	let { workloads, machineHref, showMachine = true, ended = false }: Props = $props();
</script>

<div class="table-scroll">
	<table class="data-table">
		<thead>
			<tr>
				<th>Holder</th>
				<th>Size</th>
				{#if showMachine}<th>Machine</th>{/if}
				<th>Phase</th>
				<th>Started</th>
				{#if ended}<th>Ended</th>{/if}
				<th class="right">Running time</th>
				<th class="right">Price</th>
				<th class="right">{ended ? 'Gross' : 'Gross so far'}</th>
			</tr>
		</thead>
		<tbody>
			{#each workloads as w (w.order)}
				<tr>
					<td data-label="Holder"><span><span class="mono">{w.holder ?? '—'}</span> <span class="chip neutral">client</span></span></td>
					<td data-label="Size" class="mono">{w.size ?? '—'}</td>
					{#if showMachine}
						<td data-label="Machine" class="mono">
							{#if w.peer && machineHref}<a href={machineHref(w.peer)}>{w.peer}</a>{:else}{w.peer ?? '—'}{/if}
						</td>
					{/if}
					<td data-label="Phase"><PhaseChip phase={w.phase} outcome={w.outcome} /></td>
					<td data-label="Started" class="num">{formatTime(w.started_at ?? w.queued_at)}</td>
					{#if ended}<td data-label="Ended" class="num">{formatTime(w.ended_at)}</td>{/if}
					<td data-label="Running time" class="num right">{w.started_at ? formatDuration(liveSeconds(w.started_at, w.ended_at, clock.now)) : '—'}</td>
					<td data-label="Price" class="num right">{w.receipt ? `${formatPrice(w.receipt.price_per_second, w.receipt.currency)}/s` : '—'}</td>
					<td data-label={ended ? 'Gross' : 'Gross so far'} class="num right">
						{w.receipt ? formatMoney(costSoFar(w.receipt, w.started_at, w.ended_at, clock.now), w.receipt.currency) : '—'}
					</td>
				</tr>
				{#if w.reason && w.outcome !== 'finished'}
					<tr class="reason-row">
						<td class="wide muted" data-label="Why" colspan="9">{w.reason}</td>
					</tr>
				{/if}
			{/each}
		</tbody>
	</table>
</div>

<style>
	.reason-row td {
		white-space: normal;
		font-size: 0.78rem;
	}
</style>
