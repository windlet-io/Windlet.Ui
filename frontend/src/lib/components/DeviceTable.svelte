<script lang="ts">
	import type { Device } from '#lib/apiTypes.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatBytes, formatCompute, formatTime } from '#lib/format.js';

	let { devices }: { devices: Device[] } = $props();
</script>

<div class="table-scroll" {@attach fitTable}>
	<table class="data-table">
		<thead>
			<tr>
				<th>Device</th>
				<th>Name</th>
				<th>Compute</th>
				<th class="right">Memory free / total</th>
				<th class="right">Util</th>
				<th class="right">Temp</th>
				<th class="right">Power</th>
				<th>Isolation</th>
				<th>Availability</th>
			</tr>
		</thead>
		<tbody>
			{#each devices as d (d.id)}
				<tr>
					<td data-label="Device" class="mono">{d.id}{#if d.slicing === 'mig'} <span class="chip neutral">MIG</span>{/if}</td>
					<td data-label="Name">{d.name}</td>
					<td data-label="Compute">{d.compute.map((c) => formatCompute(c)).join(', ')}</td>
					<td data-label="Memory free / total" class="num right">{formatBytes(d.memory.free_bytes)} / {formatBytes(d.memory.total_bytes)}</td>
					<td data-label="Util" class="num right">{d.utilisation_pct === null ? '—' : `${d.utilisation_pct}%`}</td>
					<td data-label="Temp" class="num right">{d.temperature_c === null ? '—' : `${d.temperature_c} °C`}</td>
					<td data-label="Power" class="num right">{d.power_w === null ? '—' : `${d.power_w} W`}</td>
					<td data-label="Isolation" class="mono">{d.isolation ?? 'process'}</td>
					<td data-label="Availability">
						{#if d.availability?.state === 'busy'}
							<span class="busy">
								<span class="status-line warning"><span class="status-dot warning"></span>Held by owner</span>
								<span class="muted small">{d.availability.until ? `until ${formatTime(d.availability.until)}` : 'until released'}{d.availability.reason ? ` · ${d.availability.reason}` : ''}</span>
							</span>
						{:else}
							<span class="status-line success"><span class="status-dot success"></span>Free</span>
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.busy {
		display: inline-flex;
		flex-direction: column;
		gap: 2px;
	}

	.small {
		font-size: 0.74rem;
		white-space: normal;
	}
</style>
