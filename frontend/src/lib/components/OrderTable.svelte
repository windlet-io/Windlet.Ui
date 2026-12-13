<script lang="ts">
	import type { Order } from '#lib/apiTypes.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatDuration, formatMoney, formatTime } from '#lib/format.js';
	import { costSoFar, liveSeconds } from '#lib/numbers.js';
	import { argsLine, argsText, cardOf, imageName, placedBy, shortOrderId, whyOf } from '#lib/orderRows.js';
	import type { OrderColumn, OrderSort } from '#lib/orderSort.js';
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
		sort?: OrderSort;
		onsort?: (column: OrderColumn) => void;
	}

	let { orders, stopIn, hrefOf, emails = new Map(), me = null, sort, onsort }: Props = $props();

	const HEADERS: { column: OrderColumn; label: string; right?: boolean }[] = [
		{ column: 'order', label: 'Order' },
		{ column: 'what', label: 'What' },
		{ column: 'who', label: 'Who' },
		{ column: 'card', label: 'Card' },
		{ column: 'phase', label: 'Phase' },
		{ column: 'started', label: 'Started' },
		{ column: 'running', label: 'Running time', right: true }
	];

	const ariaSort = (column: OrderColumn) => (sort?.column === column ? (sort.descending ? 'descending' : 'ascending') : undefined);

	const quoted = $derived(quotedNow());
	const columns = $derived(7 + (quoted ? 1 : 0) + (stopIn ? 1 : 0));
</script>

<div class="table-scroll" {@attach fitTable}>
	<table class="data-table">
		<thead>
			<tr>
				{#each HEADERS as h (h.column)}
					<th class:right={h.right} aria-sort={ariaSort(h.column)}>
						{#if onsort}
							<button type="button" class="sort" class:on={sort?.column === h.column} onclick={() => onsort(h.column)}>{h.label}<span class="arrow" aria-hidden="true">{sort?.column === h.column ? (sort.descending ? '↓' : '↑') : '↕'}</span></button>
						{:else}
							{h.label}
						{/if}
					</th>
				{/each}
				{#if quoted}<th class="right">Cost</th>{/if}
				{#if stopIn}<th></th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each orders as o (o.order)}
				{@const by = placedBy(o, emails, me)}
				{@const what = imageName(o.image)}
				{@const sent = argsLine(o.args)}
				<tr>
					<td data-label="Order" class="mono" title={o.order}>{#if hrefOf}<a href={hrefOf(o)}>{shortOrderId(o.order)}</a>{:else}{shortOrderId(o.order)}{/if}{#if o.attempt > 1} <span class="chip warning">attempt {o.attempt}</span>{/if}</td>
					<td data-label="What" class="mono what" title={[o.name, o.image, argsText(o.args)].filter(Boolean).join(' ') || undefined}>
						{#if o.name}
							<span class="line name">{o.name}</span>
							<span class="line muted small">{what ?? '—'}</span>
						{:else}
							<span class="line">{what ?? '—'}</span>
							{#if sent}<span class="line muted small">{sent}</span>{/if}
						{/if}
					</td>
					<td data-label="Who">
						{#if by}<span class="who"><span>{by.who}</span><span class="muted small">{by.how}</span></span>{:else}<span class="muted">—</span>{/if}
					</td>
					<td data-label="Card">{#if quoted && o.receipt}<ReceiptLine receipt={o.receipt} />{:else}{cardOf(o)}{/if}</td>
					<td data-label="Phase"><PhaseChip phase={o.phase} outcome={o.outcome} /></td>
					<td data-label="Started" class="num">{#if o.started_at}{formatTime(o.started_at)}{:else}<span class="muted">queued {formatTime(o.queued_at)}</span>{/if}</td>
					<td data-label="Running time" class="num right">{o.started_at ? formatDuration(liveSeconds(o.started_at, o.ended_at, clock.now)) : '—'}</td>
					{#if quoted}<td data-label="Cost" class="num right">{o.receipt ? formatMoney(o.billed ? o.billed.cost : costSoFar(o.receipt, o.started_at, o.ended_at, clock.now), o.receipt.currency) : '—'}</td>{/if}
					{#if stopIn}<td data-label="" class="action">{#if stoppable(o)}<StopOrder accountId={stopIn} order={o} />{/if}</td>{/if}
				</tr>
				{@const waits = waitsForNotice(o)}
				{#if waits}
					<tr><td class="wide muted reason" data-label="Waits for" colspan={columns}>{waits}</td></tr>
				{/if}
				{@const why = whyOf(o)}
				{#if why}
					<tr><td class="wide muted reason" data-label="Why" colspan={columns}>{why}</td></tr>
				{/if}
			{/each}
		</tbody>
	</table>
</div>

<style>
	.sort {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-transform: inherit;
		letter-spacing: inherit;
		cursor: pointer;
	}

	.sort:hover,
	.sort.on {
		color: var(--color-text-hi);
	}

	.sort:focus-visible {
		outline: 2px solid var(--color-success);
		outline-offset: 2px;
	}

	.arrow {
		opacity: 0.45;
		font-size: 0.9em;
	}

	.sort.on .arrow {
		opacity: 1;
	}

	.reason {
		white-space: normal;
		font-size: 0.78rem;
	}

	.what {
		max-width: 16rem;
	}

	.what .line {
		display: block;
		overflow-wrap: anywhere;
	}

	.what .name {
		font-family: inherit;
		font-weight: 600;
	}

	@media (min-width: 641px) {
		:global(.data-table:not(.stacked)) .what .line {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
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
