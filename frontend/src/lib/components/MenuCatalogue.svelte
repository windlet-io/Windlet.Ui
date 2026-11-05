<script lang="ts">
	import type { Filter, Menu, Offer } from '#lib/apiTypes.js';
	import { catalogueOf, roomOf, type OrderPick } from '#lib/catalogue.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatBytes, formatCompute, formatPrice } from '#lib/format.js';
	import { whyNoRoom } from '#lib/menu.js';
	import { pickable } from '#lib/orderForm.js';
	import { endSizeDrag, startPickDrag } from '#lib/state/sizeDrag.svelte.js';
	import Grip from './Grip.svelte';

	let { menu, onpick }: { menu: Menu & { currency: string }; onpick?: (pick: OrderPick) => void } = $props();

	const groups = $derived(catalogueOf(menu));

	const perSecond = (n: number) => `${formatPrice(n, menu.currency)}/s, billed by the second`;
	const hour = (n: number) => formatPrice(n, menu.currency);
	const takes = (models: string[]) =>
		models.length === 0 ? 'Takes no model on the menu now.' : models.length === 1 ? `Takes ${models[0]}.` : `Takes the cheapest free of ${models.join(', ')}, at that card's price.`;
</script>

<div class="table-scroll" {@attach fitTable}>
	<table class="data-table">
		<thead>
			<tr>
				<th>Model</th>
				<th class="right">Device memory</th>
				<th>Compute</th>
				<th class="right">Host memory</th>
				<th class="right">Disk</th>
				<th class="right">Per hour</th>
				<th>Free now / on offer</th>
				{#if onpick}<th></th>{/if}
			</tr>
		</thead>
		{#each groups as g (g.filter?.id ?? '')}
			<tbody>
				{#if g.filter}
					{@const f = g.filter}
					{@const draggable = onpick !== undefined && pickable(f)}
					<tr class="group" class:unavailable={!f.offered} class:draggable {draggable} ondragstart={(e) => draggable && startPickDrag(e, { kind: 'filter', id: f.id }, f.id)} ondragend={endSizeDrag}>
						<td data-label="Filter" class="wide">
							<span class="cell">
								<span class="mono name">{#if draggable}<Grip inline />{/if}{f.id}</span>
								{#if f.description}<span class="muted desc">{f.description}</span>{/if}
								<span class="muted desc">{takes(g.accepts)}</span>
							</span>
						</td>
						<td data-label="Device memory" class="num right">≥ {formatBytes(f.memory_bytes)}</td>
						<td data-label="Compute">{formatCompute(f.compute, true)}</td>
						<td data-label="Host memory" class="num right">{f.host_memory_bytes ? `≥ ${formatBytes(f.host_memory_bytes)}` : '—'}</td>
						<td data-label="Disk" class="num right">{f.disk_bytes ? `≥ ${formatBytes(f.disk_bytes)}` : '—'}</td>
						<td data-label="Per hour" class="num right">
							{#if f.price_per_hour && f.price_per_second}
								<span title={`${formatPrice(f.price_per_second.low, menu.currency)}–${perSecond(f.price_per_second.high)}`}>{f.price_per_hour.low === f.price_per_hour.high ? hour(f.price_per_hour.low) : `${hour(f.price_per_hour.low)}–${hour(f.price_per_hour.high)}`}</span>
							{:else}<span class="muted">—</span>{/if}
						</td>
						<td data-label="Free now / on offer">
							{@render room(f, g.accepts.length > 0 ? `Counts every card it takes: ${g.accepts.join(', ')}` : '')}
							{#if g.accepts.length > 1 && f.devices !== undefined}<span class="muted desc">of every card it takes, rows below included</span>{/if}
						</td>
						{#if onpick}
							<td data-label="" class="action">
								{#if pickable(f)}<button type="button" class="btn-secondary order" aria-label={`Order ${f.id}`} onclick={() => onpick({ kind: 'filter', id: f.id })}>Order</button>{/if}
							</td>
						{/if}
					</tr>
				{/if}
				{#each g.offers as o (o.id)}
					{@const draggable = onpick !== undefined && pickable(o)}
					<tr class:unavailable={!o.offered} class:draggable {draggable} ondragstart={(e) => draggable && startPickDrag(e, { kind: 'offer', id: o.id }, o.model)} ondragend={endSizeDrag}>
						<td data-label="Model" class="wide">
							<span class="cell offer">
								<span class="name">{#if draggable}<Grip inline />{/if}{o.model}</span>
								<span class="muted mono desc">{o.id}</span>
								{#if o.description}<span class="muted desc">{o.description}</span>{/if}
							</span>
						</td>
						<td data-label="Device memory" class="num right">{formatBytes(o.memory_bytes)}</td>
						<td data-label="Compute">{formatCompute(o.compute, true)}</td>
						<td data-label="Host memory" class="num right">{o.host_memory_bytes ? formatBytes(o.host_memory_bytes) : '—'}</td>
						<td data-label="Disk" class="num right">{o.disk_bytes ? formatBytes(o.disk_bytes) : '—'}</td>
						<td data-label="Per hour" class="num right"><span title={perSecond(o.price_per_second)}>{hour(o.price_per_hour)}</span></td>
						<td data-label="Free now / on offer">{@render room(o, '')}</td>
						{#if onpick}
							<td data-label="" class="action">
								{#if pickable(o)}<button type="button" class="btn-secondary order" aria-label={`Order ${o.model}`} onclick={() => onpick({ kind: 'offer', id: o.id })}>Order</button>{/if}
							</td>
						{/if}
					</tr>
				{/each}
			</tbody>
		{/each}
	</table>
</div>

{#snippet room(x: Offer | Filter, counts: string)}
	{@const r = roomOf(x)}
	{#if r.now === 'now'}
		<span class="status-line success" title={counts || undefined}><span class="status-dot success live"></span>{r.count ? `${r.count} free` : 'Now'}</span>
	{:else if r.now === 'queue'}
		<span class="status-line warning" title={counts || undefined}><span class="status-dot warning"></span>{r.count ? `${r.count} free, queues` : 'Queue'}</span>
		{#if whyNoRoom(x.short_of)}<span class="why">{whyNoRoom(x.short_of)}</span>{/if}
	{:else}
		<span class="status-line"><span class="status-dot"></span>Not offered</span>
	{/if}
{/snippet}

<style>
	.order {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	tr.draggable {
		cursor: grab;
	}

	tr.draggable:active {
		cursor: grabbing;
	}

	tr.group td {
		background: var(--color-surface-tint);
	}

	.cell {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 14rem;
		white-space: normal;
	}

	.offer {
		padding-left: 12px;
	}

	.name {
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.desc {
		font-size: 0.76rem;
		max-width: 340px;
	}

	.why {
		display: block;
		max-width: 14rem;
		font-size: 0.76rem;
		color: var(--color-warning);
		white-space: normal;
	}

	.unavailable {
		opacity: 0.6;
	}
</style>
