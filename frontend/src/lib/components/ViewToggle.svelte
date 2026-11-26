<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { initialChoice, writeChoice } from '#lib/state/remembered.js';

	interface View {
		id: string;
		label: string;
		icon?: 'groups' | 'bars' | 'rows';
		count?: number | null;
		pending?: boolean;
	}

	interface Props {
		views: View[];
		active: string;
		label: string;
		hash?: boolean;
		remember?: string;
		prefer?: string;
		onselect?: (id: string) => void;
	}

	let { views, active = $bindable(), label, hash = false, remember, prefer, onselect }: Props = $props();

	onMount(() => {
		active = initialChoice(hash ? location.hash : '', remember, views.map((v) => v.id), active, prefer);
	});

	function select(id: string) {
		active = id;
		onselect?.(id);
		if (remember) writeChoice(remember, id);
		if (hash) goto(`#${id}`, { shallow: true, replace: true }).catch(() => undefined);
	}
</script>

<div class="toggle" role="group" aria-label={label}>
	{#each views as v (v.id)}
		<button type="button" class:on={active === v.id} aria-pressed={active === v.id} title={v.icon ? v.label : undefined} onclick={() => select(v.id)}>
			{#if v.icon}
				<svg viewBox="0 0 16 16" aria-hidden="true">
					{#if v.icon === 'bars'}
						<rect x="1.5" y="3" width="3.5" height="11" rx="1" />
						<rect x="6.25" y="6" width="3.5" height="8" rx="1" />
						<rect x="11" y="9" width="3.5" height="5" rx="1" />
					{:else if v.icon === 'groups'}
						<rect x="1.5" y="2" width="13" height="2.5" rx="0.75" />
						<rect x="4" y="6" width="10.5" height="2" rx="0.75" />
						<rect x="1.5" y="9.5" width="13" height="2.5" rx="0.75" />
						<rect x="4" y="13.5" width="10.5" height="1.5" rx="0.75" />
					{:else}
						<rect x="1.5" y="2.5" width="13" height="2.5" rx="0.75" />
						<rect x="1.5" y="6.75" width="13" height="2.5" rx="0.75" />
						<rect x="1.5" y="11" width="13" height="2.5" rx="0.75" />
					{/if}
				</svg>
			{/if}
			<span class:iconic={!!v.icon}>{v.label}</span>
			{#if v.count !== undefined && v.count !== null}<span class="count num">{v.count}</span>{/if}
			{#if v.pending}<span class="status-dot warning live" title="In progress"></span>{/if}
		</button>
	{/each}
</div>

<style>
	.toggle {
		display: inline-flex;
		flex-shrink: 0;
		gap: 2px;
		padding: 2px;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		background: var(--color-surface-tint);
	}

	button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border: 0;
		border-radius: 999px;
		background: transparent;
		color: var(--color-text-med);
		font: inherit;
		font-size: 0.76rem;
		font-weight: 600;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background 150ms ease-out,
			color 150ms ease-out;
	}

	button:hover {
		color: var(--color-text-hi);
	}

	button.on {
		background: var(--color-surface-subtle);
		color: var(--color-text-hi);
	}

	button:focus-visible {
		outline: 2px solid var(--color-success);
		outline-offset: 1px;
	}

	svg {
		width: 13px;
		height: 13px;
		fill: currentColor;
	}

	.count {
		font-size: 0.68rem;
		padding: 0 6px;
		border-radius: 10px;
		background: var(--color-surface-subtle);
		color: var(--color-text-med);
	}

	button.on .count {
		background: var(--color-surface-tint);
	}

	@media (max-width: 640px) {
		.iconic {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		button {
			transition: none;
		}
	}
</style>
