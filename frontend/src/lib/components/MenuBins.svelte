<script lang="ts">
	import type { Menu, Size } from '#lib/apiTypes.js';
	import { formatBytes, formatPercent, formatPrice } from '#lib/format.js';
	import { binsOf, type SizeBin } from '#lib/menu.js';
	import { perHour } from '#lib/numbers.js';
	import { pickable } from '#lib/orderForm.js';
	import { endSizeDrag, startSizeDrag } from '#lib/state/sizeDrag.svelte.js';
	import Grip from './Grip.svelte';

	let { menu, onpick }: { menu: Menu & { currency: string }; onpick?: (size: string) => void } = $props();

	const W = 100;
	const H = 132;
	const INSET = 5;

	const bins = $derived(binsOf(menu));

	function state(bin: SizeBin): string {
		if (bin.tone === 'not-offered') return 'Not offered';
		if (bin.tone === 'queue') return bin.devices ? `0 of ${bin.devices} free, orders queue` : 'All booked, orders queue';
		if (bin.devices !== undefined) return `${bin.free} of ${bin.devices} free`;
		return bin.tone === 'plenty' ? 'Free now' : 'Filling up';
	}
</script>

{#if bins}
	<ul class="bins" aria-label="Room on each size now">
		{#each bins as bin, i (bin.name)}
			{@const size = menu.sizes[i]!}
			<li class={`bin ${bin.tone}`}>
				{#if onpick && pickable(size)}
					<div
						class="face pick"
						role="button"
						tabindex="0"
						draggable="true"
						aria-label={`Order ${bin.name}: drag onto Orders, or press to choose it`}
						onclick={() => onpick(bin.name)}
						onkeydown={(e) => {
							if (e.key === 'Enter' || e.key === ' ') {
								e.preventDefault();
								onpick(bin.name);
							}
						}}
						ondragstart={(e) => startSizeDrag(e, bin.name)}
						ondragend={endSizeDrag}
					>
						<Grip />
						{@render face(bin, size)}
					</div>
				{:else}
					<div class="face">
						{@render face(bin, size)}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

{#snippet face(bin: SizeBin, size: Size)}
	<span class="mono name">{bin.name}</span>
	<svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${bin.name}: ${bin.tone === 'not-offered' ? 'not offered' : `${formatPercent(bin.share)} free, ${state(bin)}`}`}>
		<rect class="well" x="1" y="1" width={W - 2} height={H - 2} rx="12" />
		{#if bin.tone !== 'not-offered'}
			<rect class="fill" x={INSET} y={INSET} width={W - 2 * INSET} height={H - 2 * INSET} rx="8" style={`transform: scaleY(${bin.share})`} />
		{/if}
	</svg>
	<span class="share num">{bin.tone === 'not-offered' ? '—' : formatPercent(bin.share)}</span>
	<span class="state">{state(bin)}</span>
	<span class="muted floor num">{formatBytes(size.memory_bytes)} · {formatPrice(perHour(size.price_per_second), menu.currency)}/h</span>
{/snippet}

<style>
	.bins {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 16px;
		margin: 0;
		padding: 8px 0;
		list-style: none;
	}

	.bin {
		min-width: 0;
	}

	.face {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		min-width: 0;
		padding: 6px 4px;
		border: 1px solid transparent;
		border-radius: var(--radius-btn);
		text-align: center;
	}

	.pick {
		position: relative;
		cursor: grab;
		touch-action: manipulation;
		-webkit-user-select: none;
		user-select: none;
	}

	.pick:hover {
		border-color: var(--color-success);
		background: var(--color-surface-hover);
	}

	.pick:active {
		cursor: grabbing;
	}

	.pick:focus-visible {
		outline: 2px solid var(--color-success);
		outline-offset: 1px;
	}

	svg {
		width: 100%;
		max-width: 96px;
		height: auto;
		margin: 4px 0;
	}

	.well {
		fill: var(--color-surface-tint);
		stroke: var(--color-border-light);
		stroke-width: 1.5;
	}

	.not-offered .well {
		fill: none;
		stroke-dasharray: 6 5;
	}

	.fill {
		transform-box: fill-box;
		transform-origin: bottom;
		transition: transform 600ms ease-out;
	}

	.plenty .fill {
		fill: var(--viz-cat-3);
	}

	.filling .fill {
		fill: var(--viz-cat-4);
	}

	.name {
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.share {
		font-size: 1.25rem;
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.state {
		font-size: 0.8rem;
		color: var(--color-text-med);
	}

	.plenty .state {
		color: var(--color-success);
	}

	.filling .state,
	.queue .state {
		color: var(--color-warning);
	}

	.floor {
		font-size: 0.74rem;
	}

	@media (max-width: 560px) {
		.bins {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.fill {
			transition: none;
		}
	}
</style>
