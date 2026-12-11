<script lang="ts">
	import { untrack } from 'svelte';
	import type { AccountModel, JobOutput, ModelResults, ObjectUrl } from '#lib/apiTypes.js';
	import { fetchOwn } from '#lib/fetchOwn.js';
	import { formatTime } from '#lib/format.js';
	import { imageOf, modelResultsUrl, noResultsOf, resultsFromOf } from '#lib/modelsPage.js';
	import { accountHref } from '#lib/navItems.js';
	import { outputFilePath, readOutputFile, readsAlone } from '#lib/outputFile.js';
	import { imageMimeOf, RESULTS_IMAGE_MAX_BYTES, unreadNote } from '#lib/results.js';
	import { ResultsReader } from '#lib/resultsReader.svelte.js';
	import ResultsBody from './ResultsBody.svelte';

	interface Props {
		model: AccountModel;
		readOf: number;
		path: string;
		accountId: string;
	}

	let { model, readOf, path, accountId }: Props = $props();

	const reader = new ResultsReader<ModelResults>();
	const results = $derived(reader.results);
	const failed = $derived(reader.failed);

	const note = $derived(unreadNote(results?.unread ?? null));
	const from = $derived(results ? resultsFromOf(results, formatTime) : '');

	const prefix = $derived(model.model);

	$effect(() => {
		const asked = prefix;
		void readOf;
		untrack(() => void reader.read(modelResultsUrl(path, asked)));
	});

	async function showImage(file: string): Promise<string | null> {
		const mime = imageMimeOf(file);
		if (!mime) return null;
		const at = imageOf(model, file, results?.source ?? null);
		try {
			if ('order' in at) {
				const output = await fetchOwn<JobOutput>(outputFilePath(accountHref(accountId, `orders/${at.order}/output`), at.path));
				if (!readsAlone(output.archive) || !output.file || output.file.bytes > RESULTS_IMAGE_MAX_BYTES) return null;
				return URL.createObjectURL(new Blob([await readOutputFile(output)], { type: mime }));
			}
			const object = await fetchOwn<ObjectUrl>(`${accountHref(accountId, 'storage')}?key=${encodeURIComponent(at.key)}`);
			if (object.bytes > RESULTS_IMAGE_MAX_BYTES) return null;
			const answer = await fetch(object.url);
			if (!answer.ok) return null;
			const blob = await answer.blob();
			return blob.size === object.bytes ? URL.createObjectURL(new Blob([blob], { type: mime })) : null;
		} catch {
			return null;
		}
	}
</script>

<div class="model-results">
	{#if failed}
		<p class="muted">The results could not be read just now. Close and open the row again.</p>
	{:else if results === null}
		<p class="muted">Reading the results…</p>
	{:else if results.markdown}
		<p class="from muted">{from}</p>
		<ResultsBody markdown={results.markdown} imageOf={showImage} />
	{:else}
		<p class="muted">{note ?? noResultsOf(model)}</p>
	{/if}
</div>

<style>
	.model-results {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
	}

	.muted {
		margin: 0;
		font-size: 0.82rem;
		color: var(--color-text-lo);
	}

	.from {
		font-size: 0.76rem;
	}
</style>
