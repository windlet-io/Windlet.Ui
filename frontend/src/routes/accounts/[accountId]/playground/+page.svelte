<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Playground } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import ModelsPanel from '#lib/components/ModelsPanel.svelte';
	import PlaygroundForm from '#lib/components/PlaygroundForm.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import { fetchOwn } from '#lib/fetchOwn.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { playable } from '#lib/playground.js';
	import { wait } from '#lib/wait.js';

	const ORDER_SHOWS_WITHIN_MS = 15_000;
	const ORDER_ASKED_EVERY_MS = 1000;

	const res = new OwnResource<Playground>();
	const leaving = new AbortController();
	const accountId = $derived(page.params.accountId ?? '');
	const path = $derived(accountHref(accountId, 'playground'));
	const SECTIONS = [
		{ id: 'train', label: 'Train' },
		{ id: 'models', label: 'Models' }
	];
	let section = $state('train');
	let modelsSeen = $state(false);
	$effect(() => {
		if (section === 'models') modelsSeen = true;
	});
	const pickedModel = $derived(page.url.searchParams.get('model'));

	onMount(() => {
		void res.load();
		return () => {
			leaving.abort();
			res.dispose();
		};
	});

	const templates = $derived(playable(res.data?.templates ?? []));
	let chosen = $state('');
	let busy = $state(false);
	const template = $derived(templates.find((t) => t.name === chosen) ?? templates[0] ?? null);
	const models = $derived(res.data?.menu?.own_models ?? []);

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

<p class="intro">Try your GPUs on a ready job: pick what to run, change what it explains, and it runs on one of your machines as an ordinary order you can follow live. Then load what it trained and talk to it.</p>

<div class="sections">
	<Tabs tabs={SECTIONS} bind:active={section} label="Playground" />
</div>

<div id="panel-models" role="tabpanel" aria-labelledby="tab-models" class="panel-section" hidden={section !== 'models'}>
	{#if modelsSeen || pickedModel}
		<ModelsPanel {accountId} picked={pickedModel} />
	{/if}
</div>

<div id="panel-train" role="tabpanel" aria-labelledby="tab-train" class="panel-section" hidden={section !== 'train'}>
	<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to try your GPUs." />

	{#if res.data}
		{#if !template}
			<div class="panel">
				<EmptyState title="Nothing to try yet" description="Windlet lists no ready job with settings to change just now. Any image still runs from the overview." />
			</div>
		{:else}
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
				<ContentCard title={template.title} subtitle={template.description}>
					<PlaygroundForm {template} {models} stored={res.data.storage?.objects ?? []} runs={res.data.runs} runsIncomplete={res.data.runsIncomplete} runsUnread={res.data.runsUnread} menuUnavailable={res.data.menuUnavailable} {path} onplaced={opened} onbusy={(b) => (busy = b)} />
				</ContentCard>
			{/key}
		{/if}
	{/if}
</div>

<style>
	.intro {
		margin: 0;
		padding-left: 1rem;
		font-size: 0.9rem;
		color: var(--color-text-med);
		max-width: 70ch;
	}

	.sections {
		flex-shrink: 0;
	}

	.panel-section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
	}

	.panel-section[hidden] {
		display: none;
	}

	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.pill {
		padding: 8px 14px;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		font-size: 0.85rem;
		color: var(--color-text-hi);
		cursor: pointer;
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
