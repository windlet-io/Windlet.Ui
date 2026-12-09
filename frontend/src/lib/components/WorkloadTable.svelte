<script lang="ts">
	import type { Workload } from '#lib/apiTypes.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatDuration, formatPrice, formatTime } from '#lib/format.js';
	import { liveSeconds } from '#lib/numbers.js';
	import { shortDeviceId } from '#lib/nodes.js';
	import { argsLine, argsText, cardOf, imageName } from '#lib/orderRows.js';
	import { quotedNow } from '#lib/state/live.svelte.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import PhaseChip from './PhaseChip.svelte';

	let { workloads, orderHref }: { workloads: Workload[]; orderHref: (order: string) => string } = $props();

	const quoted = $derived(quotedNow());
</script>

<div class="table-scroll" {@attach fitTable}>
	<table class="data-table">
		<thead>
			<tr>
				<th>Order</th>
				<th>What ran</th>
				<th>Card</th>
				<th>Device</th>
				<th>Phase</th>
				<th>Started</th>
				<th>Ended</th>
				<th class="right">Running time</th>
				{#if quoted}<th class="right">Price</th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each workloads as w (w.order)}
				<tr>
					<td data-label="Order">{#if w.holder === 'self'}<a class="mono" href={orderHref(w.order)}>{w.order.slice(0, 8)}</a>{#if w.attempt > 1}<span class="muted"> · attempt {w.attempt}</span>{/if}{:else}<span class="muted">another account's</span> <span class="mono">{w.holder}</span>{/if}</td>
					<td data-label="What ran" class="mono what" title={w.holder === 'self' ? [w.image, argsText(w.args)].filter(Boolean).join(' ') || undefined : undefined}>
						{#if w.holder === 'self'}
							<span class="line">{imageName(w.image) ?? '—'}</span>
							{#if argsLine(w.args)}<span class="line muted args">{argsLine(w.args)}</span>{/if}
						{:else}—{/if}
					</td>
					<td data-label="Card" class="mono">{cardOf(w)}</td>
					<td data-label="Device" class="mono" title={w.device ?? undefined}>{w.device ? shortDeviceId(w.device) : '—'}</td>
					<td data-label="Phase"><PhaseChip phase={w.phase} outcome={w.outcome} /></td>
					<td data-label="Started" class="num">{formatTime(w.started_at ?? w.queued_at)}</td>
					<td data-label="Ended" class="num">{formatTime(w.ended_at)}</td>
					<td data-label="Running time" class="num right">{w.started_at ? formatDuration(liveSeconds(w.started_at, w.ended_at, clock.now)) : '—'}</td>
					{#if quoted}<td data-label="Price" class="num right">{w.receipt ? `${formatPrice(w.receipt.price_per_second, w.receipt.currency)}/s` : '—'}</td>{/if}
				</tr>
				{#if w.reason && w.outcome !== 'finished'}
					<tr class="reason-row">
						<td class="wide muted" data-label="Why" colspan={quoted ? 9 : 8}>{w.reason}</td>
					</tr>
				{/if}
			{/each}
		</tbody>
	</table>
</div>

<style>
	.what {
		max-width: 18rem;
	}

	.what .line {
		display: block;
		overflow-wrap: anywhere;
	}

	@media (min-width: 641px) {
		:global(.data-table:not(.stacked)) .what .line {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}

	.args {
		font-size: 0.74rem;
	}

	.reason-row td {
		white-space: normal;
		font-size: 0.78rem;
	}
</style>
