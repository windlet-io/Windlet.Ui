<script lang="ts">
	import type { Menu } from '#lib/apiTypes.js';
	import { formatBytes, formatCompute, formatPercent, formatPrice } from '#lib/format.js';
	import { perHour } from '#lib/numbers.js';

	let { menu }: { menu: Menu & { currency: string } } = $props();
</script>

<div class="table-scroll">
	<table class="data-table">
		<thead>
			<tr>
				<th>Size</th>
				<th class="right">Device memory</th>
				<th>Compute</th>
				<th class="right">Host memory</th>
				<th class="right">Disk</th>
				<th class="right">Share</th>
				<th class="right">Per second</th>
				<th class="right">Per hour</th>
				<th>Offered</th>
				<th>Now</th>
			</tr>
		</thead>
		<tbody>
			{#each menu.sizes as s (s.name)}
				<tr class:unavailable={!s.offered}>
					<td data-label="Size" class="wide">
						<span class="size">
							<span class="mono name">{s.name}</span>
							{#if s.description}<span class="muted desc">{s.description}</span>{/if}
						</span>
					</td>
					<td data-label="Device memory" class="num right">≥ {formatBytes(s.memory_bytes)}</td>
					<td data-label="Compute">{formatCompute(s.compute, true)}</td>
					<td data-label="Host memory" class="num right">{s.host_memory_bytes ? `≥ ${formatBytes(s.host_memory_bytes)}` : '—'}</td>
					<td data-label="Disk" class="num right">{s.disk_bytes ? formatBytes(s.disk_bytes) : '—'}</td>
					<td data-label="Share" class="num right">{s.share === 1 ? 'whole' : formatPercent(s.share)}</td>
					<td data-label="Per second" class="num right">{formatPrice(s.price_per_second, menu.currency)}</td>
					<td data-label="Per hour" class="num right">{formatPrice(perHour(s.price_per_second), menu.currency)}</td>
					<td data-label="Offered">
						{#if s.offered}<span class="status-line success"><span class="status-dot success"></span>Yes</span>{:else}<span class="status-line"><span class="status-dot"></span>No</span>{/if}
					</td>
					<td data-label="Available now">
						{#if s.available_now}<span class="status-line success"><span class="status-dot success live"></span>Now</span>{:else if s.offered}<span class="status-line warning"><span class="status-dot warning"></span>Queue</span>{:else}<span class="muted">—</span>{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.size {
		display: flex;
		flex-direction: column;
		gap: 2px;
		white-space: normal;
	}

	.name {
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.desc {
		font-size: 0.76rem;
		max-width: 320px;
	}

	.unavailable {
		opacity: 0.6;
	}
</style>
