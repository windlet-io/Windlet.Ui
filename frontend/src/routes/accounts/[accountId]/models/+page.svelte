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
	import { HIDDEN_TAG, labelsOf, MODEL_TAGS_MOST, placeOf } from '#lib/modelsPage.js';
	import { accountHref } from '#lib/navItems.js';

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

	function startAdding(model: AccountModel) {
		adding = model.model;
		draft = '';
		list.problem = '';
	}
</script>

<PageIntro
	label="About Models"
	text="Every model your account holds, the newest first: each folder of an order's output that holds a model (adapter_config.json, config.json, or a file a server loads), and each folder you uploaded under models/. Open a row for the results.md in its folder. Tags are your own labels, such as a version or a benchmark, to find models by; nothing here is scored or ranked."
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
			<EmptyState
				title={list.tag === HIDDEN_TAG ? 'No hidden models' : list.tag ? `No models tagged ${list.tag}` : list.chips.includes(HIDDEN_TAG) ? 'Every model is hidden' : 'No models yet'}
				description={list.tag === HIDDEN_TAG ? 'A model you hide leaves the list and waits here, to show again.' : list.tag ? 'Tag one from the full list.' : list.chips.includes(HIDDEN_TAG) ? 'Hidden lists them, each with Unhide to show it again.' : 'An order that writes a model to /output lists it here once its output is stored, and so does a folder uploaded under models/ holding one, or a results.md.'}
			/>
		{:else if list.listing && list.rows.length > 0}
			<div class="table-scroll" {@attach fitTable}>
				<table class="data-table">
					<thead><tr><th>Model</th><th>Tags</th><th>Stored</th><th>Kept</th><th></th></tr></thead>
					<tbody>
						{#each list.rows as m (m.model)}
							<tr>
								<td data-label="Model" class="model">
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
									{:else if m.tags.length < MODEL_TAGS_MOST}
										<button class="link" type="button" onclick={() => startAdding(m)}>Add tag</button>
									{/if}
								</td>
								<td data-label="Stored">{formatTime(m.stored_at)}</td>
								<td data-label="Kept">{m.expires_at ? `Until ${formatTime(m.expires_at)}` : 'Until deleted'}</td>
								<td class="row-actions">
									<span class="actions">
									<button class="btn-secondary small" type="button" aria-expanded={open === m.model} onclick={() => (open = open === m.model ? null : m.model)}>
										{open === m.model ? 'Close results' : m.has_results ? 'Results' : 'No results'}
									</button>
									{#if m.tags.includes(HIDDEN_TAG)}
										<button class="btn-secondary small" type="button" disabled={list.working === m.model} onclick={() => list.setTag(m, HIDDEN_TAG, false)}>Unhide</button>
									{:else}
										<button class="btn-secondary small" type="button" disabled={list.working === m.model} aria-label={`Hide ${m.name}`} onclick={() => list.setTag(m, HIDDEN_TAG, true)}>Hide</button>
									{/if}
									</span>
								</td>
							</tr>
							{#if open === m.model}
								<tr class="opened">
									<td class="wide" colspan="5"><ModelResults model={m} readOf={list.listing.of} {path} {accountId} /></td>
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

	.actions {
		display: inline-flex;
		flex-wrap: nowrap;
		gap: 6px;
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
