<script lang="ts">
	import { nearestPoint, pathOf, segmentsOf, type Domain, type SeriesPoint } from '#lib/charts.js';
	import { formatClock } from '#lib/format.js';

	interface Props {
		title: string;
		points: SeriesPoint[];
		domain: Domain;
		max: number;
		color: 1 | 2 | 3 | 4 | 5 | 6;
		format: (value: number) => string;
	}

	let { title, points, domain, max, color, format }: Props = $props();

	const W = 600;
	const H = 140;

	let plot: HTMLDivElement | undefined = $state();
	let hover = $state<number | null>(null);

	const segments = $derived(segmentsOf(points, domain, max, W, H));
	const lone = $derived(segments.filter((s) => s.length === 1).map((s) => s[0]!));
	const latest = $derived([...points].reverse().find((p) => p.value !== null) ?? null);
	const marked = $derived(hover === null ? null : (points[hover] ?? null));
	const markedAt = $derived(marked && marked.value !== null ? segmentsOf([marked], domain, max, W, H)[0]?.[0] : undefined);

	function onMove(e: PointerEvent) {
		const box = plot?.getBoundingClientRect();
		if (!box || box.width === 0) return;
		hover = nearestPoint(points, domain, W, ((e.clientX - box.left) / box.width) * W);
	}
</script>

<figure class="chart" style={`--series: var(--viz-cat-${color})`}>
	<figcaption>
		<span class="title"><span class="key" aria-hidden="true"></span>{title}</span>
		<span class="now num">{latest?.value != null ? format(latest.value) : 'no reading'}</span>
	</figcaption>
	<div class="frame">
		<div class="axis num" aria-hidden="true">
			<span>{format(max)}</span>
			<span>{format(0)}</span>
		</div>
		<div
			class="plot"
			bind:this={plot}
			role="img"
			aria-label={`${title}: ${points.filter((p) => p.value !== null).length} readings, the latest ${latest?.value != null ? format(latest.value) : 'none'}`}
			onpointermove={onMove}
			onpointerdown={onMove}
			onpointerleave={() => (hover = null)}
		>
			<svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
				<line class="grid" x1="0" x2={W} y1="0.5" y2="0.5" vector-effect="non-scaling-stroke" />
				<line class="grid" x1="0" x2={W} y1={H / 2} y2={H / 2} vector-effect="non-scaling-stroke" />
				<line class="base" x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} vector-effect="non-scaling-stroke" />
				{#each segments as segment, i (i)}
					{#if segment.length > 1}
						<path class="area" d={`${pathOf(segment)} L${segment.at(-1)!.x} ${H} L${segment[0]!.x} ${H} Z`} />
						<path class="line" d={pathOf(segment)} vector-effect="non-scaling-stroke" />
					{/if}
				{/each}
				{#if markedAt}
					<line class="cross" x1={markedAt.x} x2={markedAt.x} y1="0" y2={H} vector-effect="non-scaling-stroke" />
				{/if}
			</svg>
			{#each lone as p, i (i)}
				<span class="dot" style={`left: ${(p.x / W) * 100}%; top: ${(p.y / H) * 100}%`}></span>
			{/each}
			{#if markedAt && marked && marked.value !== null}
				<span class="dot" style={`left: ${(markedAt.x / W) * 100}%; top: ${(markedAt.y / H) * 100}%`}></span>
				<span class="tip" class:flip={markedAt.x > W / 2} style={`left: ${(markedAt.x / W) * 100}%`}>
					<span class="num">{format(marked.value)}</span>
					<span class="when">{formatClock(marked.at)}</span>
				</span>
			{/if}
		</div>
	</div>
</figure>

<style>
	.chart {
		margin: 0;
		display: grid;
		gap: 6px;
		min-width: 0;
	}

	figcaption {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 8px;
		font-size: 0.8rem;
	}

	.title {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--color-text-med);
	}

	.key {
		width: 12px;
		height: 2px;
		border-radius: 1px;
		background: var(--series);
	}

	.now {
		color: var(--color-text-hi);
		font-weight: 600;
	}

	.frame {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 6px;
	}

	.axis {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		font-size: 0.68rem;
		color: var(--color-text-lo);
		text-align: right;
	}

	.plot {
		position: relative;
		height: 120px;
		touch-action: pan-y;
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	.grid,
	.base {
		stroke: var(--color-border);
		stroke-width: 1;
	}

	.cross {
		stroke: var(--color-text-lo);
		stroke-width: 1;
	}

	.line {
		fill: none;
		stroke: var(--series);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}

	.area {
		fill: var(--series);
		opacity: 0.1;
	}

	.dot {
		position: absolute;
		width: 8px;
		height: 8px;
		margin: -6px 0 0 -6px;
		border-radius: 50%;
		background: var(--series);
		border: 2px solid var(--color-card-bg);
		pointer-events: none;
	}

	.tip {
		position: absolute;
		top: 0;
		transform: translateX(8px);
		display: grid;
		gap: 1px;
		padding: 4px 8px;
		border-radius: var(--radius-chip);
		border: 1px solid var(--color-border-light);
		background: var(--color-card-bg);
		color: var(--color-text-hi);
		font-size: 0.75rem;
		white-space: nowrap;
		pointer-events: none;
	}

	.tip.flip {
		transform: translateX(calc(-100% - 8px));
	}

	.when {
		color: var(--color-text-lo);
		font-size: 0.68rem;
	}
</style>
