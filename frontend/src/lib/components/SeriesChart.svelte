<script lang="ts">
	import { nearestPoint, pathOf, segmentsOf, type Domain, type Range, type SeriesPoint } from '#lib/charts.js';
	import { formatClock } from '#lib/format.js';

	type Color = 1 | 2 | 3 | 4 | 5 | 6;

	interface Series {
		label: string;
		points: SeriesPoint[];
		color: Color;
	}

	interface Mark {
		x: number;
		label: string;
	}

	interface Props {
		title: string;
		series: Series[];
		domain: Domain;
		range: Range;
		format: (value: number) => string;
		formatX?: (x: number) => string;
		mark?: Mark | null;
		ends?: boolean;
	}

	let { title, series, domain, range, format, formatX = (x) => formatClock(new Date(x).toISOString()), mark = null, ends = false }: Props = $props();

	const W = 600;
	const H = 140;

	let plot: HTMLDivElement | undefined = $state();
	let hoverX = $state<number | null>(null);

	const drawn = $derived(
		series.map((s) => {
			const segments = segmentsOf(s.points, domain, range, W, H);
			return {
				...s,
				segments,
				lone: segments.filter((g) => g.length === 1).map((g) => g[0]!),
				latest: [...s.points].reverse().find((p) => p.value !== null) ?? null
			};
		})
	);
	const many = $derived(series.length > 1);
	const markX = $derived(mark ? segmentsOf([{ x: mark.x, value: range.min }], domain, range, W, H)[0]?.[0]?.x : undefined);
	const marked = $derived(
		hoverX === null
			? []
			: drawn.flatMap((s) => {
					const i = nearestPoint(s.points, domain, W, hoverX!);
					const p = i === null ? null : s.points[i];
					const at = p && p.value !== null ? segmentsOf([p], domain, range, W, H)[0]?.[0] : undefined;
					return p && p.value !== null && at ? [{ label: s.label, color: s.color, value: p.value, x: p.x, at }] : [];
				})
	);
	const crossAt = $derived(marked[0]?.at.x);

	function onMove(e: PointerEvent) {
		const box = plot?.getBoundingClientRect();
		if (!box || box.width === 0) return;
		hoverX = ((e.clientX - box.left) / box.width) * W;
	}

	function said(s: (typeof drawn)[number]): string {
		return `${s.label} ${s.points.filter((p) => p.value !== null).length} points, the latest ${s.latest?.value != null ? format(s.latest.value) : 'none'}`;
	}
</script>

<figure class="chart">
	<figcaption>
		<span class="title">
			{#if !many}<span class="key" style={`--series: var(--viz-cat-${series[0]?.color ?? 1})`} aria-hidden="true"></span>{/if}{title}
		</span>
		<span class="now num">
			{#each drawn as s (s.label)}
				<span class="latest" style={`--series: var(--viz-cat-${s.color})`}>
					{#if many}<span class="key" aria-hidden="true"></span><span class="label">{s.label}</span>{/if}<span>{s.latest?.value != null ? format(s.latest.value) : many ? '—' : 'no reading'}</span>
				</span>
			{/each}
		</span>
	</figcaption>
	<div class="frame">
		<div class="axis num" aria-hidden="true">
			<span>{format(range.max)}</span>
			<span>{format(range.min)}</span>
		</div>
		<div
			class="plot"
			bind:this={plot}
			role="img"
			aria-label={`${title}: ${drawn.map(said).join('; ')}${mark ? `; ${mark.label}` : ''}`}
			onpointermove={onMove}
			onpointerdown={onMove}
			onpointerleave={() => (hoverX = null)}
		>
			<svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
				<line class="grid" x1="0" x2={W} y1="0.5" y2="0.5" vector-effect="non-scaling-stroke" />
				<line class="grid" x1="0" x2={W} y1={H / 2} y2={H / 2} vector-effect="non-scaling-stroke" />
				<line class="base" x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} vector-effect="non-scaling-stroke" />
				{#if markX !== undefined}
					<line class="mark" x1={markX} x2={markX} y1="0" y2={H} vector-effect="non-scaling-stroke" />
				{/if}
				{#each drawn as s (s.label)}
					<g style={`--series: var(--viz-cat-${s.color})`}>
						{#each s.segments as segment, i (i)}
							{#if segment.length > 1}
								{#if !many}<path class="area" d={`${pathOf(segment)} L${segment.at(-1)!.x} ${H} L${segment[0]!.x} ${H} Z`} />{/if}
								<path class="line" d={pathOf(segment)} vector-effect="non-scaling-stroke" />
							{/if}
						{/each}
					</g>
				{/each}
				{#if crossAt !== undefined}
					<line class="cross" x1={crossAt} x2={crossAt} y1="0" y2={H} vector-effect="non-scaling-stroke" />
				{/if}
			</svg>
			{#each drawn as s (s.label)}
				{#each s.lone as p, i (i)}
					<span class="dot" style={`--series: var(--viz-cat-${s.color}); left: ${(p.x / W) * 100}%; top: ${(p.y / H) * 100}%`}></span>
				{/each}
			{/each}
			{#if mark && markX !== undefined}
				<span class="mark-label" class:flip={markX > W / 2} style={`left: ${(markX / W) * 100}%`}>{mark.label}</span>
			{/if}
			{#if marked.length > 0 && crossAt !== undefined}
				{#each marked as m (m.label)}
					<span class="dot" style={`--series: var(--viz-cat-${m.color}); left: ${(m.at.x / W) * 100}%; top: ${(m.at.y / H) * 100}%`}></span>
				{/each}
				<span class="tip" class:flip={crossAt > W / 2} style={`left: ${(crossAt / W) * 100}%`}>
					{#each marked as m (m.label)}
						<span class="num" style={`--series: var(--viz-cat-${m.color})`}>{#if many}<span class="key" aria-hidden="true"></span>{`${m.label} `}{/if}{format(m.value)}</span>
					{/each}
					<span class="when">{formatX(marked[0]!.x)}</span>
				</span>
			{/if}
		</div>
		{#if ends}
			<div class="ends num" aria-hidden="true">
				<span>{formatX(domain.from)}</span>
				<span>{formatX(domain.to)}</span>
			</div>
		{/if}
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
		display: inline-flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 2px 10px;
		color: var(--color-text-hi);
		font-weight: 600;
	}

	.latest {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}

	.label {
		color: var(--color-text-med);
		font-weight: 400;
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

	.ends {
		grid-column: 2;
		display: flex;
		justify-content: space-between;
		font-size: 0.68rem;
		color: var(--color-text-lo);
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

	.mark {
		stroke: var(--color-text-med);
		stroke-width: 1;
		stroke-dasharray: 4 3;
	}

	.mark-label {
		position: absolute;
		bottom: 2px;
		transform: translateX(4px);
		font-size: 0.68rem;
		color: var(--color-text-med);
		white-space: nowrap;
		pointer-events: none;
	}

	.mark-label.flip {
		transform: translateX(calc(-100% - 4px));
	}

	.tip .key {
		display: inline-block;
		vertical-align: middle;
		margin-right: 4px;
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
