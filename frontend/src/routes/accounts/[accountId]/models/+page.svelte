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
	import { fetchOwn, OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatTime, shortId } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { MODEL_NAME_MAX } from '#lib/models.js';
	import { isModelTag, type Listing, listingOf, MODEL_TAGS_MOST, modelsQuery, placeOf, stale, TAG_RULE, tagOf, tagsAcross, withMore, withRow, withTag } from '#lib/modelsPage.js';
	import { accountHref } from '#lib/navItems.js';
	import { recheckSession } from '#lib/state/session.svelte.js';

	const res = new OwnResource<AccountModels>();
	const accountId = $derived(page.params.accountId ?? '');
	const path = $derived(accountHref(accountId, 'models'));

	let tag = $state<string | null>(null);
	let listing = $state<Listing | null>(null);
	let reading = $state(false);
	let open = $state<string | null>(null);
	let adding = $state<string | null>(null);
	let draft = $state('');
	let problem = $state('');
	let working = $state<string | null>(null);
	let known = $state<string[]>([]);

	const models = $derived(listing?.rows ?? []);
	const next = $derived(listing?.next ?? null);

	$effect(() => {
		const data = res.data;
		if (!data) return;
		untrack(() => {
			listing = listingOf(data, listing);
			if (tag === null) known = tagsAcross(data.models, null);
		});
	});
	const tags = $derived([...new Set([...tagsAcross(models, tag), ...known])].sort());

	onMount(() => {
		void read();
		res.rereadOnStorageChanges();
		res.rereadOnFacts(new Set(['OutputsStored', 'OutputForgotten', 'OutputExpired']));
		return () => res.dispose();
	});

	function read() {
		if (listing) listing = stale(listing);
		return res.load(() => `${page.url.pathname}${modelsQuery(tag, null)}`);
	}

	function filter(to: string | null) {
		if (to === tag) return;
		tag = to;
		open = null;
		void read();
	}

	async function readMore() {
		if (!listing?.next || reading) return;
		const of = listing.of;
		reading = true;
		try {
			const page = await fetchOwn<AccountModels>(`${path}${modelsQuery(tag, listing.next)}`);
			if (listing) listing = withMore(listing, of, page);
		} catch (err) {
			refused(err, 'The next models could not be read. Try again.');
		} finally {
			reading = false;
		}
	}

	function refused(err: unknown, fallback: string): string {
		if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
		const message = err instanceof OwnFetchError && err.status < 500 ? err.message : fallback;
		problem = message;
		return message;
	}

	function changed(model: AccountModel) {
		if (listing) listing = withRow(listing, model);
	}

	async function rename(model: AccountModel, name: string): Promise<string | null> {
		try {
			await postOwn(path, { action: 'rename-model', model: model.model, name });
			await res.refresh();
			return null;
		} catch (err) {
			return refused(err, 'The name was not saved. Try again.');
		}
	}

	async function setTag(model: AccountModel, value: string, held: boolean) {
		const t = tagOf(value);
		problem = '';
		if (!isModelTag(t)) {
			problem = TAG_RULE;
			return;
		}
		if (held && !model.tags.includes(t) && model.tags.length >= MODEL_TAGS_MOST) {
			problem = `A model holds at most ${MODEL_TAGS_MOST} tags: take one off first.`;
			return;
		}
		working = model.model;
		try {
			await postOwn(path, { action: held ? 'tag-model' : 'untag-model', model: model.model, tag: t });
			changed(withTag(model, t, held));
			if (held && !known.includes(t)) known = [...known, t].sort();
			adding = null;
			draft = '';
		} catch (err) {
			refused(err, 'The tag was not saved. Try again.');
		} finally {
			working = null;
		}
	}

	function startAdding(model: AccountModel) {
		adding = model.model;
		draft = '';
		problem = '';
	}
</script>

<PageIntro
	label="About Models"
	text="Every model your account holds, the newest first: each folder of an order's output that holds a model (adapter_config.json, config.json, or a file a server loads), and each folder you uploaded under models/. Open a row for the results.md in its folder. Tags are your own labels, such as a version or a benchmark, to find models by; nothing here is scored or ranked."
/>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => read()} signInBody="Sign in to see your account's models." />

{#if listing}
	<ContentCard title="Models" subtitle="Trained here or uploaded, the newest stored first" info>
		{#if tags.length > 0}
			<div class="filter" role="group" aria-label="Show models with a tag">
				<button class="chip" class:on={tag === null} type="button" aria-pressed={tag === null} onclick={() => filter(null)}>All</button>
				{#each tags as t (t)}
					<button class="chip" class:on={tag === t} type="button" aria-pressed={tag === t} onclick={() => filter(t)}>{t}</button>
				{/each}
			</div>
		{/if}
		{#if problem}<p class="error" role="alert">{problem}</p>{/if}
		{#if models.length === 0}
			<EmptyState
				title={tag ? `No models tagged ${tag}` : 'No models yet'}
				description={tag ? 'Tag one from the full list.' : 'An order that writes a model to /output lists it here once its output is stored, and so does a folder uploaded under models/ holding one, or a results.md.'}
			/>
		{:else}
			<div class="table-scroll" {@attach fitTable}>
				<table class="data-table">
					<thead><tr><th>Model</th><th>Tags</th><th>Stored</th><th>Kept</th><th></th></tr></thead>
					<tbody>
						{#each models as m (m.model)}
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
									{#each m.tags as t (t)}
										<span class="tag">{t}<button type="button" class="untag" aria-label={`Take ${t} off ${m.name}`} disabled={working === m.model} onclick={() => setTag(m, t, false)}>×</button></span>
									{/each}
									{#if adding === m.model}
										<form class="add-tag" onsubmit={(e) => { e.preventDefault(); void setTag(m, draft, true); }}>
											<input type="text" bind:value={draft} maxlength="32" placeholder="v5" aria-label={`Tag for ${m.name}`} readonly={working === m.model} />
											<button class="btn-secondary small" type="submit" disabled={working === m.model}>{working === m.model ? 'Saving…' : 'Add'}</button>
											<button class="link" type="button" onclick={() => (adding = null)}>Cancel</button>
										</form>
									{:else if m.tags.length < MODEL_TAGS_MOST}
										<button class="link" type="button" onclick={() => startAdding(m)}>Add tag</button>
									{/if}
								</td>
								<td data-label="Stored">{formatTime(m.stored_at)}</td>
								<td data-label="Kept">{m.expires_at ? `Until ${formatTime(m.expires_at)}` : 'Until deleted'}</td>
								<td class="row-actions">
									<button class="btn-secondary small" type="button" aria-expanded={open === m.model} onclick={() => (open = open === m.model ? null : m.model)}>
										{open === m.model ? 'Hide results' : m.has_results ? 'Results' : 'No results'}
									</button>
								</td>
							</tr>
							{#if open === m.model}
								<tr class="opened">
									<td class="wide" colspan="5"><ModelResults model={m} {path} {accountId} /></td>
								</tr>
							{/if}
						{/each}
					</tbody>
				</table>
			</div>
			{#if next}
				<button class="btn-secondary more" type="button" disabled={reading} onclick={readMore}>{reading ? 'Reading…' : 'Show more'}</button>
			{/if}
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

	.error {
		margin: 0;
		font-size: 0.82rem;
		color: var(--color-danger);
	}
</style>
