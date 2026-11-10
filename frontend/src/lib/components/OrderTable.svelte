<script lang="ts">
	import type { Order } from '#lib/apiTypes.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatDuration, formatMoney, formatTime } from '#lib/format.js';
	import { costSoFar, liveSeconds } from '#lib/numbers.js';
	import { waitsForNotice } from '#lib/phases.js';
	import { quotesPrices } from '#lib/menu.js';
	import { orderedAs } from '#lib/receipt.js';
	import { live } from '#lib/state/live.svelte.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import MockAction from './MockAction.svelte';
	import PhaseChip from './PhaseChip.svelte';
	import ReceiptLine from './ReceiptLine.svelte';

	let { orders, showStop = false, hrefOf }: { orders: Order[]; showStop?: boolean; hrefOf?: (o: Order) => string } = $props();

	const quoted = $derived(quotesPrices(live.menu));
	const columns = $derived(7 + (quoted ? 1 : 0) + (showStop ? 1 : 0));
</script>

<div class="table-scroll" {@attach fitTable}>
	<table class="data-table">
		<thead>
			<tr>
				<th>Order</th>
				<th>Ordered</th>
				<th>Phase</th>
				<th>Queued</th>
				<th>Started</th>
				<th class="right">Running time</th>
				<th>Receipt</th>
				{#if quoted}<th class="right">Cost</th>{/if}
				{#if showStop}<th></th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each orders as o (o.order)}
				<tr>
					<td data-label="Order" class="mono">{#if hrefOf}<a href={hrefOf(o)}>{o.order}</a>{:else}{o.order}{/if}{#if o.attempt > 1} <span class="chip warning">attempt {o.attempt}</span>{/if}</td>
					<td data-label="Ordered" class="mono">{orderedAs(o) ?? '—'}</td>
					<td data-label="Phase"><PhaseChip phase={o.phase} outcome={o.outcome} /></td>
					<td data-label="Queued" class="num">{formatTime(o.queued_at)}</td>
					<td data-label="Started" class="num">{formatTime(o.started_at)}</td>
					<td data-label="Running time" class="num right">{o.started_at ? formatDuration(liveSeconds(o.started_at, o.ended_at, clock.now)) : '—'}</td>
					<td data-label="Receipt" class="num">
						{#if o.receipt}<ReceiptLine receipt={o.receipt} />{:else}<span class="muted">when placed</span>{/if}
					</td>
					{#if quoted}<td data-label="Cost" class="num right">{o.receipt ? formatMoney(o.billed ? o.billed.cost : costSoFar(o.receipt, o.started_at, o.ended_at, clock.now), o.receipt.currency) : '—'}</td>{/if}
					{#if showStop}<td data-label="" class="action"><MockAction label="Stop" command={`stop-job naming ${o.order}`} /></td>{/if}
				</tr>
				{@const waits = waitsForNotice(o)}
				{#if waits}
					<tr><td class="wide muted reason" data-label="Waits for" colspan={columns}>{waits}</td></tr>
				{/if}
				{#if o.reason && o.outcome !== 'finished'}
					<tr><td class="wide muted reason" data-label="Why" colspan={columns}>{o.reason}</td></tr>
				{/if}
			{/each}
		</tbody>
	</table>
</div>

<style>
	.reason {
		white-space: normal;
		font-size: 0.78rem;
	}

	.action :global(.mock-action) {
		padding: 5px 10px;
		font-size: 0.78rem;
	}
</style>
