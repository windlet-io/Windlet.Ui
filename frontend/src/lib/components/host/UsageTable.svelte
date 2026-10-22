<script lang="ts">
	import type { UsageJob } from '#lib/apiTypes.js';
	import { formatDuration, formatMoney, formatPrice, formatTime } from '#lib/format.js';

	interface Props {
		jobs: (UsageJob & { holder?: string | null })[];
		showHolder?: boolean;
		showMachine?: boolean;
	}

	let { jobs, showHolder = false, showMachine = false }: Props = $props();
</script>

<div class="table-scroll">
	<table class="data-table">
		<thead>
			<tr>
				<th>Job</th>
				{#if showHolder}<th>Holder</th>{/if}
				<th>Size</th>
				{#if showMachine}<th>Machine</th>{/if}
				<th>Started</th>
				<th>Ended</th>
				<th class="right">Billed</th>
				<th class="right">Price</th>
				<th class="right">Cost</th>
			</tr>
		</thead>
		<tbody>
			{#each jobs as j (j.cloud + j.job)}
				<tr>
					<td data-label="Job" class="mono">{j.job}</td>
					{#if showHolder}<td data-label="Holder"><span><span class="mono">{j.holder ?? '—'}</span> <span class="chip neutral">client</span></span></td>{/if}
					<td data-label="Size" class="mono">{j.size}</td>
					{#if showMachine}<td data-label="Machine" class="mono">{j.peer ?? '—'}</td>{/if}
					<td data-label="Started" class="num">{formatTime(j.started)}</td>
					<td data-label="Ended" class="num">
						{#if j.running}<span class="status-line success"><span class="status-dot success live"></span>running</span>{:else}{formatTime(j.ended)}{#if j.end_inferred} <span class="chip warning" title="Its machine was lost: billed to the last moment it was heard">inferred</span>{/if}{/if}
					</td>
					<td data-label="Billed" class="num right">{formatDuration(j.seconds)}</td>
					<td data-label="Price" class="num right">
						{j.intervals.length > 1 ? `${j.intervals.length} prices` : `${formatPrice(j.intervals[0]?.price_per_second ?? 0, j.currency)}/s`}
					</td>
					<td data-label="Cost" class="num right">{formatMoney(j.cost, j.currency)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
