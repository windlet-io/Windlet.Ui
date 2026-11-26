<script lang="ts">
	import type { Order } from '#lib/apiTypes.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatDuration, formatMoney, formatTime } from '#lib/format.js';
	import { costSoFar, liveSeconds } from '#lib/numbers.js';
	import { cardOf, imageName, placedBy, shortOrderId } from '#lib/orderRows.js';
	import { waitsForNotice } from '#lib/phases.js';
	import { quotedNow } from '#lib/state/live.svelte.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { stoppable } from '#lib/stopOrder.js';
	import PhaseChip from './PhaseChip.svelte';
	import ReceiptLine from './ReceiptLine.svelte';
	import StopOrder from './StopOrder.svelte';

	interface Props {
		orders: Order[];
		stopIn?: string;
		hrefOf?: (o: Order) => string;
		emails?: Map<string, string | null>;
		me?: string | null;
	}

	let { orders, stopIn, hrefOf, emails = new Map(), me = null }: Props = $props();

	const quoted = $derived(quotedNow());
	const columns = $derived(7 + (quoted ? 1 : 0) + (stopIn ? 1 : 0));
</script>

<div class="table-scroll" {@attach fitTable}>
	<table class="data-table">
		<thead>
			<tr>
				<th>Order</th>
				<th>What</th>
				<th>Who</th>
				<th>Card</th>
				<th>Phase</th>
				<th>Started</th>
				<th class="right">Running time</th>
				{#if quoted}<th class="right">Cost</th>{/if}
				{#if stopIn}<th></th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each orders as o (o.order)}
				{@const by = placedBy(o, emails, me)}
				{@const what = imageName(o.image)}
				<tr>
					<td data-label="Order" class="mono" title={o.order}>{#if hrefOf}<a href={hrefOf(o)}>{shortOrderId(o.order)}</a>{:else}{shortOrderId(o.order)}{/if}{#if o.attempt > 1} <span class="chip warning">attempt {o.attempt}</span>{/if}</td>
					<td data-label="What" class="mono what" title={o.image ?? undefined}>{what ?? '—'}</td>
					<td data-label="Who">
						{#if by}<span class="who"><span>{by.who}</span><span class="muted small">{by.how}</span></span>{:else}<span class="muted">—</span>{/if}
					</td>
					<td data-label="Card">{#if quoted && o.receipt}<ReceiptLine receipt={o.receipt} />{:else}{cardOf(o)}{/if}</td>
					<td data-label="Phase" title={o.outcome === 'stopped' ? (o.reason ?? undefined) : undefined}><PhaseChip phase={o.phase} outcome={o.outcome} /></td>
					<td data-label="Started" class="num">{#if o.started_at}{formatTime(o.started_at)}{:else}<span class="muted">queued {formatTime(o.queued_at)}</span>{/if}</td>
					<td data-label="Running time" class="num right">{o.started_at ? formatDuration(liveSeconds(o.started_at, o.ended_at, clock.now)) : '—'}</td>
					{#if quoted}<td data-label="Cost" class="num right">{o.receipt ? formatMoney(o.billed ? o.billed.cost : costSoFar(o.receipt, o.started_at, o.ended_at, clock.now), o.receipt.currency) : '—'}</td>{/if}
					{#if stopIn}<td data-label="" class="action">{#if stoppable(o)}<StopOrder accountId={stopIn} order={o} />{/if}</td>{/if}
				</tr>
				{@const waits = waitsForNotice(o)}
				{#if waits}
					<tr><td class="wide muted reason" data-label="Waits for" colspan={columns}>{waits}</td></tr>
				{/if}
				{#if o.reason && (o.outcome === 'failed' || o.outcome === 'lost')}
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

	.what {
		max-width: 16rem;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.who {
		display: inline-flex;
		flex-direction: column;
		gap: 2px;
	}

	.small {
		font-size: 0.74rem;
		white-space: normal;
	}
</style>
