<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import type { Playground } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import PlaygroundForm from '#lib/components/PlaygroundForm.svelte';
	import { fetchOwn } from '#lib/fetchOwn.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { modelsOn, NOT_ON_MENU, playable } from '#lib/playground.js';
	import { wait } from '#lib/wait.js';

	interface Props {
		accountId: string;
		on?: string[] | null;
		nested?: boolean;
	}

	let { accountId, on = null, nested = false }: Props = $props();

	const ORDER_SHOWS_WITHIN_MS = 15_000;
	const ORDER_ASKED_EVERY_MS = 1000;

	const res = new OwnResource<Playground>();
	res.rereadOnNodeChanges();
	res.rereadOnMenusWhile(() => on !== null && models.length === 0);
	const leaving = new AbortController();
	const path = $derived(accountHref(accountId, 'playground'));

	onMount(() => {
		void res.load(() => path);
		return () => {
			leaving.abort();
			res.dispose();
		};
	});

	const templates = $derived(playable(res.data?.templates ?? []));
	let chosen = $state('');
	let busy = $state(false);
	const template = $derived(templates.find((t) => t.name === chosen) ?? templates[0] ?? null);
	const models = $derived(modelsOn(res.data?.menu?.own_models ?? [], on));

	async function opened(order: string) {
		const href = accountHref(accountId, `orders/${order}`);
		const until = Date.now() + ORDER_SHOWS_WITHIN_MS;
		while (Date.now() < until && !leaving.signal.aborted) {
			try {
				await fetchOwn(href);
				break;
			} catch {
				await wait(ORDER_ASKED_EVERY_MS, leaving.signal);
			}
		}
		if (!leaving.signal.aborted) await goto(href);
	}
</script>

{#snippet form()}
	{#if res.data && template}
		<PlaygroundForm {template} {models} stored={res.data.storage?.objects ?? []} runs={res.data.runs} runsShort={res.data.runsShort} menuUnavailable={res.data.menuUnavailable} {path} onplaced={opened} onbusy={(b) => (busy = b)} noModels={on === null ? undefined : NOT_ON_MENU} />
	{/if}
{/snippet}

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(() => path)} signInBody="Sign in to try your GPUs." />

{#if res.data}
	{#if !template}
		<div class="panel">
			<EmptyState title="Nothing to try yet" description="Windlet lists no ready job with settings to change just now. Any image still runs from a card's Order under Cards." />
		</div>
	{:else}
		<div class="train">
			{#if templates.length > 1}
				<div class="tabs" role="radiogroup" aria-label="What to run">
					{#each templates as t (t.name)}
						<label class="pill" class:on={template.name === t.name}>
							<input type="radio" name="template" value={t.name} checked={template.name === t.name} disabled={busy} onchange={() => (chosen = t.name)} />
							{t.title}
						</label>
					{/each}
				</div>
			{/if}
			{#key template.name}
				{#if nested}
					<div class="nested">
						<h3 class="what">{template.title}</h3>
						<details class="about">
							<summary>What it does</summary>
							<p class="muted">{template.description}</p>
						</details>
						{@render form()}
					</div>
				{:else}
					<ContentCard title={template.title} subtitle={template.description} info>
						{@render form()}
					</ContentCard>
				{/if}
			{/key}
		</div>
	{/if}
{/if}

<style>
	.train {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
	}

	.nested {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.what {
		margin: 0;
		font-size: 0.95rem;
		color: var(--color-text-hi);
	}

	.about {
		margin: 0 0 8px;
		font-size: 0.82rem;
	}

	.about summary {
		min-height: 32px;
		display: inline-flex;
		align-items: center;
		color: var(--color-text-med);
		cursor: pointer;
	}

	.about summary:hover {
		color: var(--color-accent);
	}

	.about p {
		margin: 4px 0 0;
	}

	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.pill {
		min-height: 36px;
		display: inline-flex;
		align-items: center;
		padding: 8px 14px;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		font-size: 0.85rem;
		color: var(--color-text-hi);
		cursor: pointer;
		transition:
			border-color 0.15s ease,
			background 0.15s ease;
	}

	.pill:hover {
		border-color: var(--color-row-active-border);
		background: var(--color-row-hover-bg);
	}

	.pill.on {
		border-color: var(--color-success);
		background: var(--color-surface-tint);
	}

	.pill input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
</style>
