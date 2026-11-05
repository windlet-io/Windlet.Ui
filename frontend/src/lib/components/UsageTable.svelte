<script lang="ts">
	import type { UsageJob } from '#lib/apiTypes.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatDuration, formatMoney, formatPrice, formatTime } from '#lib/format.js';
	import { endNote } from '#lib/numbers.js';

	let { jobs }: { jobs: UsageJob[] } = $props();
</script>

<div class="table-scroll" {@attach fitTable}>
	<table class="data-table">
		<thead>
			<tr>
				<th>Order</th>
				<th>Ran as</th>
				<th>Started</th>
				<th>Ended</th>
				<th class="right">Elapsed</th>
				<th class="right">Price</th>
				<th class="right">Cost</th>
			</tr>
		</thead>
		<tbody>
			{#each jobs as j (j.job)}
				{@const note = endNote(j)}
				<tr>
					<td data-label="Order" class="mono">{j.order ?? j.job}</td>
					<td data-label="Ran as" class="mono">{j.model ?? j.size ?? j.asked ?? '—'}</td>
					<td data-label="Started" class="num">{formatTime(j.started)}</td>
					<td data-label="Ended" class="num">
						{#if j.running}<span class="status-line success"><span class="status-dot success live"></span>running</span>{:else}{formatTime(j.ended)}{#if note} <span class="chip warning" title={note.title}>{note.label}</span>{/if}{/if}
					</td>
					<td data-label="Elapsed" class="num right">{formatDuration(j.seconds)}</td>
					<td data-label="Price" class="num right">
						{j.intervals.length > 1 ? `${j.intervals.length} prices` : `${formatPrice(j.intervals[0]?.price_per_second ?? 0, j.currency)}/s`}
					</td>
					<td data-label="Cost" class="num right">{formatMoney(j.cost, j.currency)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
