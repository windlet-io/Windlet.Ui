<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import type { AccountModel, AccountModels } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import ModelResults from '#lib/components/ModelResults.svelte';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import RenameText from '#lib/components/RenameText.svelte';
	import { postOwn } from '#lib/fetchOwn.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatTime, shortId } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { MODEL_NAME_MAX } from '#lib/models.js';
	import { failureOf, ModelsList } from '#lib/modelsList.svelte.js';
	import { canAddTag, emptyOf, HIDDEN_TAG, labelsOf, placeOf } from '#lib/modelsPage.js';
	import { accountHref } from '#lib/navItems.js';
	import { foldsOnClick } from '#lib/rowFold.js';

	const res = new OwnResource<AccountModels>();
	const accountId = $derived(page.params.accountId ?? '');
	const path = $derived(accountHref(accountId, 'models'));
	const list = new ModelsList(() => path);

	let open = $state<string | null>(null);
	let adding = $state<string | null>(null);
	let draft = $state('');

	$effect(() => {
		const data = res.data;
		if (data) untrack(() => list.loaded(data));
	});

	onMount(() => {
		void read();
		res.rereadOnStorageChanges();
		res.rereadOnFacts(new Set(['OutputsStored', 'OutputForgotten', 'OutputExpired']));
		return () => res.dispose();
	});

	function read() {
		list.restart();
		return res.load(() => `${page.url.pathname}${list.query()}`);
	}

	function filter(to: string | null) {
		if (!list.filter(to)) return;
		open = null;
		adding = null;
		void res.load(() => `${page.url.pathname}${list.query()}`);
	}

	async function rename(model: AccountModel, name: string): Promise<string | null> {
		try {
			await postOwn(path, { action: 'rename-model', model: model.model, name });
			await res.refresh();
			return null;
		} catch (err) {
			return failureOf(err, 'The name was not saved. Try again.');
		}
	}

	async function addTag(model: AccountModel) {
		if (await list.setTag(model, draft, true)) {
			adding = null;
			draft = '';
		}
	}

	function toggle(model: string) {
		open = open === model ? null : model;
	}

	function startAdding(model: AccountModel) {
		adding = model.model;
		draft = '';
		list.problem = '';
	}
</script>

<PageIntro
	label="About Models"
	text="Every model your account holds, the newest first: each folder of an order's output that holds a model (adapter_config.json, config.json, or a file a server loads), and each folder you uploaded under models/. Open a row for its details, such as its results. Tags are your own labels, such as a version or a benchmark, to find models by; nothing here is scored or ranked."
/>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => read()} signInBody="Sign in to see your account's models." />

{#if list.listing || list.tag !== null}
	<ContentCard title="Models" subtitle="Trained here or uploaded, the newest stored first" info>
		{#if list.chips.length > 0 || list.tag !== null}
			<div class="filter" role="group" aria-label="Show models with a tag">
				<button class="chip" class:on={list.tag === null} type="button" aria-pressed={list.tag === null} onclick={() => filter(null)}>All</button>
				{#each list.chips.filter((t) => t !== HIDDEN_TAG) as t (t)}
					<button class="chip" class:on={list.tag === t} type="button" aria-pressed={list.tag === t} onclick={() => filter(t)}>{t}</button>
				{/each}
				{#if list.chips.includes(HIDDEN_TAG)}
					<button class="chip hidden-chip" class:on={list.tag === HIDDEN_TAG} type="button" aria-pressed={list.tag === HIDDEN_TAG} onclick={() => filter(HIDDEN_TAG)}>Hidden</button>
				{/if}
			</div>
		{/if}
		{#if list.problem}<p class="error" role="alert">{list.problem}</p>{/if}
		{#if list.cut}<p class="muted cut">Your account holds more orders' outputs or files under models/ than are read at once, so some models are not listed. Deleting outputs or files under models/ you no longer need lists them.</p>{/if}
		{#if list.empty}
			{@const none = emptyOf(list.tag, list.chips)}
			<EmptyState title={none.title} description={none.description} />
		{:else if list.listing && list.rows.length > 0}
			<div class="table-scroll" {@attach fitTable}>
				<table class="data-table">
					<thead><tr><th>Model</th><th>Tags</th><th>Stored</th><th>Kept</th><th></th></tr></thead>
					<tbody>
						{#each list.rows as m (m.model)}
							<tr class="folds" class:open={open === m.model} {@attach foldsOnClick(() => toggle(m.model))}>
								<td data-label="Model" class="model">
									<div class="model-line">
										<button
											class="fold"
											class:up={open === m.model}
											type="button"
											aria-expanded={open === m.model}
											aria-controls={`details-${m.model}`}
											aria-label={open === m.model ? `Close the details of ${m.name}` : `Open the details of ${m.name}`}
											onclick={() => toggle(m.model)}
										>
											<svg viewBox="0 0 16 16" aria-hidden="true"><polyline points="4,6 8,10 12,6" /></svg>
										</button>
										<div class="model-text">
											<span class="name" class:made={m.named === 'made'}>{m.name}</span>
											<span class="where muted mono">
												{#if m.kind === 'order' && m.order}
													<a href={accountHref(accountId, `orders/${m.order}`)}>Order {shortId(m.order, 8)}</a> · {placeOf(m)}
												{:else}
													<a href={`${accountHref(accountId, 'storage')}?under=${encodeURIComponent(m.model)}`}>{m.model}</a>
												{/if}
											</span>
											{#if m.files_truncated}<span class="muted note">Its output's list of files was cut: a model past it is not listed.</span>{/if}
											<RenameText label={`Rename ${m.name}`} value={m.named === 'own' ? m.name : ''} placeholder={m.named === 'own' ? '' : m.name} max={MODEL_NAME_MAX} hint="Leave it empty for the name made for it." save={(name) => rename(m, name)} />
										</div>
									</div>
								</td>
								<td data-label="Tags" class="tags">
									{#each labelsOf(m) as t (t)}
										<span class="tag">{t}<button type="button" class="untag" aria-label={`Take ${t} off ${m.name}`} disabled={list.working === m.model} onclick={() => list.setTag(m, t, false)}>×</button></span>
									{/each}
									{#if adding === m.model}
										<form class="add-tag" onsubmit={(e) => { e.preventDefault(); void addTag(m); }}>
											<input type="text" bind:value={draft} maxlength="32" placeholder="v5" aria-label={`Tag for ${m.name}`} readonly={list.working === m.model} />
											<button class="btn-secondary small" type="submit" disabled={list.working === m.model}>{list.working === m.model ? 'Saving…' : 'Add'}</button>
											<button class="link" type="button" onclick={() => (adding = null)}>Cancel</button>
										</form>
									{:else if canAddTag(m)}
										<button class="link" type="button" onclick={() => startAdding(m)}>Add tag</button>
									{/if}
								</td>
								<td data-label="Stored">{formatTime(m.stored_at)}</td>
								<td data-label="Kept">{m.expires_at ? `Until ${formatTime(m.expires_at)}` : 'Until deleted'}</td>
								<td class="row-actions">
									{#if m.tags.includes(HIDDEN_TAG)}
										<button class="btn-secondary small" type="button" disabled={list.working === m.model} onclick={() => list.setTag(m, HIDDEN_TAG, false)}>Unhide</button>
									{:else}
										<button class="btn-secondary small" type="button" disabled={list.working === m.model} aria-label={`Hide ${m.name}`} onclick={() => list.setTag(m, HIDDEN_TAG, true)}>Hide</button>
									{/if}
								</td>
							</tr>
							{#if open === m.model}
								<tr class="opened">
									<td class="wide" colspan="5">
										<div class="details" id={`details-${m.model}`}>
											<section aria-label="Results">
												<h3 class="pane-title">Results</h3>
												<ModelResults model={m} readOf={list.listing.of} {path} {accountId} />
											</section>
										</div>
									</td>
								</tr>
							{/if}
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
		{#if list.listing?.next}
			<button class="btn-secondary more" type="button" disabled={list.reading} onclick={() => list.more()}>{list.reading ? 'Reading…' : 'Show more'}</button>
		{/if}
	</ContentCard>
{/if}

<style>
	.filter {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 4px;
	}

	.chip {
		padding: 3px 10px;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		background: none;
		font-size: 0.78rem;
		color: var(--color-text-med);
		cursor: pointer;
	}

	.chip.on {
		border-color: var(--color-accent);
		color: var(--color-accent);
	}

	.model {
		max-width: 26rem;
	}

	.model .name,
	.model .where,
	.model .note {
		display: block;
		overflow-wrap: anywhere;
	}

	.model .name.made {
		color: var(--color-text-med);
	}

	.where,
	.note {
		font-size: 0.74rem;
	}

	.tags {
		max-width: 18rem;
	}

	.tag {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		margin: 0 4px 4px 0;
		padding: 1px 4px 1px 8px;
		border-radius: 999px;
		background: var(--color-surface-subtle);
		font-size: 0.76rem;
	}

	.untag {
		padding: 0 4px;
		border: 0;
		background: none;
		color: var(--color-text-lo);
		cursor: pointer;
	}

	.add-tag {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.add-tag input {
		flex: 1 1 6rem;
		min-width: 0;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		font-size: 0.78rem;
		color: var(--color-accent);
		cursor: pointer;
	}

	.row-actions {
		text-align: right;
	}

	.folds {
		cursor: pointer;
	}

	.folds.open td {
		border-bottom-color: transparent;
	}

	.model-line {
		display: flex;
		align-items: flex-start;
		gap: 4px;
		min-width: 0;
	}

	.model-text {
		min-width: 0;
	}

	.fold {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 22px;
		height: 22px;
		margin-left: -4px;
		padding: 0;
		border: 0;
		border-radius: 4px;
		background: none;
		color: var(--color-text-lo);
		cursor: pointer;
	}

	.fold:hover,
	.folds:hover .fold {
		color: var(--color-text-hi);
	}

	.fold:focus-visible {
		outline: 2px solid var(--color-success);
		outline-offset: 1px;
	}

	.fold svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: transform 150ms ease-out;
	}

	.fold.up svg {
		transform: rotate(180deg);
	}

	@media (prefers-reduced-motion: reduce) {
		.fold svg {
			transition: none;
		}
	}

	.details {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
		padding: 16px 20px;
		align-self: stretch;
		white-space: normal;
		contain: inline-size;
		overflow-x: auto;
	}

	.pane-title {
		margin: 0 0 6px;
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-text-lo);
	}

	.hidden-chip {
		margin-left: auto;
	}

	.small {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.opened td {
		background: var(--color-surface-subtle);
	}

	.more {
		justify-self: start;
		margin-top: 8px;
	}

	.muted {
		color: var(--color-text-lo);
	}

	.cut {
		margin: 0;
		font-size: 0.8rem;
	}

	.error {
		margin: 0;
		font-size: 0.82rem;
		color: var(--color-danger);
	}
</style>
