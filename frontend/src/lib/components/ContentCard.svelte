<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import InfoToggle from '#lib/components/InfoToggle.svelte';
	import { linkedTo, openWhenLinked } from '#lib/state/linked.js';
	import { aboutKeyOf, readChoice, writeChoice } from '#lib/state/remembered.js';

	interface Props {
		title?: string;
		subtitle?: string;
		badge?: string;
		info?: boolean;
		collapsible?: boolean;
		startFolded?: boolean;
		open?: boolean;
		anchor?: string;
		actions?: Snippet;
		children?: Snippet;
	}

	let { title = '', subtitle = '', badge = '', info = false, collapsible = false, startFolded = false, open = false, anchor, actions, children }: Props = $props();

	const id = $props.id();
	const ABOUT = ['shown', 'hidden'] as const;
	const aboutKey = $derived(aboutKeyOf(page.route.id, title));
	let shown = $state(false);
	const FOLD = ['open', 'closed'] as const;
	const foldKey = $derived(`fold:${title}`);
	let foldedAway = $state(untrack(() => collapsible && startFolded));
	const closed = $derived(foldedAway && !open);

	$effect(() => {
		if (info) shown = readChoice(aboutKey, ABOUT, 'hidden') === 'shown';
	});

	onMount(() => {
		if (collapsible) foldedAway = readChoice(foldKey, FOLD, startFolded ? 'closed' : 'open') === 'closed' && !linkedTo(location.hash, anchor);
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
							<InfoToggle {shown} controls={`${id}-about`} label={shown ? `Hide what ${title} shows` : `What ${title} shows`} ontoggle={toggleAbout} />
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
