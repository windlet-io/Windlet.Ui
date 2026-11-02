<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { linkedTo, openWhenLinked } from '#lib/state/linked.js';
	import { readChoice, writeChoice } from '#lib/state/remembered.js';

	interface Props {
		title?: string;
		subtitle?: string;
		badge?: string;
		info?: boolean;
		collapsible?: boolean;
		open?: boolean;
		anchor?: string;
		actions?: Snippet;
		children?: Snippet;
	}

	let { title = '', subtitle = '', badge = '', info = false, collapsible = false, open = false, anchor, actions, children }: Props = $props();

	const id = $props.id();
	const ABOUT = ['shown', 'hidden'] as const;
	const aboutKey = $derived(`about:${title}`);
	let shown = $state(false);
	const FOLD = ['open', 'closed'] as const;
	const foldKey = $derived(`fold:${title}`);
	let foldedAway = $state(false);
	const closed = $derived(foldedAway && !open);

	onMount(() => {
		if (info) shown = readChoice(aboutKey, ABOUT, 'hidden') === 'shown';
		if (collapsible) foldedAway = readChoice(foldKey, FOLD, 'open') === 'closed' && !linkedTo(location.hash, anchor);
		return collapsible ? openWhenLinked(anchor, () => (foldedAway = false), window) : undefined;
	});

	function toggleFold() {
		foldedAway = !closed;
		writeChoice(foldKey, foldedAway ? 'closed' : 'open');
	}

	function toggleAbout() {
		shown = !shown;
		writeChoice(aboutKey, shown ? 'shown' : 'hidden');
	}
</script>

<section class="card" class:closed id={anchor} aria-labelledby={title ? `${id}-title` : undefined}>
	{#if title || badge || actions}
		<header class="card-header">
			<div class="card-heading">
				{#if title}
					<div class="card-title-row">
						<h2 class="card-title" id={`${id}-title`}>{title}</h2>
						{#if info && subtitle}
							<button
								type="button"
								class="info"
								class:on={shown}
								aria-expanded={shown}
								aria-controls={`${id}-about`}
								aria-label={shown ? `Hide what ${title} shows` : `What ${title} shows`}
								onclick={toggleAbout}
							>
								<svg viewBox="0 0 16 16" aria-hidden="true">
									<circle cx="8" cy="8" r="6.75" />
									<line x1="8" y1="7.25" x2="8" y2="11.5" />
									<circle class="dot" cx="8" cy="4.75" r="0.6" />
								</svg>
							</button>
						{/if}
					</div>
				{/if}
				{#if subtitle && (!info || shown)}<p class="card-subtitle" id={`${id}-about`}>{subtitle}</p>{/if}
			</div>
			<div class="card-side">
				{#if badge}<span class="chip neutral">{badge}</span>{/if}
				{#if actions && !closed}{@render actions()}{/if}
				{#if collapsible}
					<button
						type="button"
						class="fold"
						aria-expanded={!closed}
						aria-controls={`${id}-body`}
						aria-label={closed ? `Show ${title}` : `Fold ${title} away`}
						disabled={open}
						onclick={toggleFold}
					>
						<svg viewBox="0 0 16 16" aria-hidden="true"><polyline points="4,6 8,10 12,6" /></svg>
					</button>
				{/if}
			</div>
		</header>
	{/if}
	{#if children && !closed}<div id={`${id}-body`}>{@render children()}</div>{/if}
</section>

<style>
	.card {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		background: var(--color-card-bg);
		border: 1px solid var(--color-card-border);
		border-radius: var(--radius-card);
		padding: 12px;
	}

	.card-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 10px;
	}

	.card-heading {
		min-width: 0;
	}

	.card-title {
		margin: 0;
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--color-text-primary);
	}

	.card-title-row {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.info {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 22px;
		height: 22px;
		padding: 0;
		border: 0;
		border-radius: 999px;
		background: transparent;
		color: var(--color-text-lo);
		cursor: pointer;
	}

	.info:hover,
	.info.on {
		color: var(--color-text-hi);
		background: var(--color-surface-hover);
	}

	.info:focus-visible {
		outline: 2px solid var(--color-success);
		outline-offset: 1px;
	}

	.info svg {
		width: 15px;
		height: 15px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.4;
		stroke-linecap: round;
	}

	.info .dot {
		fill: currentColor;
	}

	.fold {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 26px;
		height: 26px;
		padding: 0;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		background: var(--color-surface-tint);
		color: var(--color-text-med);
		cursor: pointer;
	}

	.fold:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.fold:hover:not(:disabled) {
		color: var(--color-text-hi);
	}

	.fold:focus-visible {
		outline: 2px solid var(--color-success);
		outline-offset: 1px;
	}

	.fold svg {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: transform 150ms ease-out;
	}

	.closed .fold svg {
		transform: rotate(-90deg);
	}

	.closed .card-header {
		margin-bottom: 0;
	}

	@media (prefers-reduced-motion: reduce) {
		.fold svg {
			transition: none;
		}
	}

	.card-subtitle {
		margin: 2px 0 0;
		font-size: 0.78rem;
		color: var(--color-text-lo);
	}

	.card-side {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}

	@media (min-width: 641px) {
		.card {
			padding: 16px;
		}
	}
</style>
