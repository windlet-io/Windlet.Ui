<script lang="ts">
	import type { Menu } from '#lib/apiTypes.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatBytes, formatCompute, formatPercent, formatPrice } from '#lib/format.js';
	import { sizeNow } from '#lib/menu.js';
	import { perHour } from '#lib/numbers.js';

	let { menu, floors = true }: { menu: Menu & { currency: string }; floors?: boolean } = $props();
</script>

<div class="table-scroll" {@attach fitTable}>
	<table class="data-table">
		<thead>
			<tr>
				<th>Size</th>
				{#if floors}
					<th class="right">Device memory</th>
					<th>Compute</th>
					<th class="right">Host memory</th>
					<th class="right">Disk</th>
					<th class="right">Share</th>
				{/if}
				<th class="right">Per second</th>
				<th class="right">Per hour</th>
				{#if floors}<th>Offered</th>{/if}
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
					{#if floors}
						<td data-label="Device memory" class="num right">≥ {formatBytes(s.memory_bytes)}</td>
						<td data-label="Compute">{formatCompute(s.compute, true)}</td>
						<td data-label="Host memory" class="num right">{s.host_memory_bytes ? `≥ ${formatBytes(s.host_memory_bytes)}` : '—'}</td>
						<td data-label="Disk" class="num right">{s.disk_bytes ? formatBytes(s.disk_bytes) : '—'}</td>
						<td data-label="Share" class="num right">{s.share === 1 ? 'whole' : formatPercent(s.share)}</td>
					{/if}
					<td data-label="Per second" class="num right">{formatPrice(s.price_per_second, menu.currency)}</td>
					<td data-label="Per hour" class="num right">{formatPrice(perHour(s.price_per_second), menu.currency)}</td>
					{#if floors}
						<td data-label="Offered">
							{#if s.offered}<span class="status-line success"><span class="status-dot success"></span>Yes</span>{:else}<span class="status-line"><span class="status-dot"></span>No</span>{/if}
						</td>
					{/if}
					<td data-label="Available now">
						{#if sizeNow(s) === 'now'}<span class="status-line success"><span class="status-dot success live"></span>Now</span>{:else if sizeNow(s) === 'queue'}<span class="status-line warning"><span class="status-dot warning"></span>Queue</span>{:else if floors}<span class="muted">—</span>{:else}<span class="status-line"><span class="status-dot"></span>Not offered</span>{/if}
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
		min-width: 12rem;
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
