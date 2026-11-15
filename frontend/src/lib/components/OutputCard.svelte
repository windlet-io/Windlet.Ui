<script lang="ts">
	import type { JobOutput, OutputState } from '#lib/apiTypes.js';
	import { fetchOwn } from '#lib/fetchOwn.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatBytes, formatNumber } from '#lib/format.js';
	import { handlePromiseError } from '#lib/handlePromiseError.js';
	import { listingOf, outputNotice, type OutputListing } from '#lib/output.js';
	import { Paging } from '#lib/state/paging.svelte.js';
	import ContentCard from './ContentCard.svelte';
	import Pager from './Pager.svelte';

	interface Props {
		path: string;
		order: string;
		outputState: OutputState;
		modelsHref: string;
	}

	let { path, order, outputState, modelsHref }: Props = $props();

	let listing = $state<OutputListing | null>(null);
	let error = $state('');
	let downloading = $state(false);
	let readFor: OutputState | null = null;

	const paging = new Paging('output-files');
	const shown = $derived(paging.of(listing?.files ?? []));
	const notice = $derived(outputNotice(outputState, listing?.reason ?? null));
	const subtitle = $derived(
		outputState === 'stored' && listing
			? `${formatNumber(listing.files.length, 0)}${listing.files_truncated ? '+' : ''} ${listing.files.length === 1 ? 'file' : 'files'}${listing.bytes !== null ? `, ${formatBytes(listing.bytes)} packed` : ''}`
			: 'What the job left in /output'
	);

	async function read(want: OutputState) {
		try {
			const output = await fetchOwn<JobOutput>(path);
			if (want !== outputState) return;
			listing = listingOf(output);
			error = '';
		} catch (err) {
			error = err instanceof Error ? err.message : 'Could not read the output.';
		}
	}

	$effect(() => {
		const now = outputState;
		if (now === readFor || (now !== 'stored' && now !== 'failed')) return;
		readFor = now;
		void read(now);
	});

	async function download() {
		if (downloading) return;
		downloading = true;
		try {
			const output = await fetchOwn<JobOutput>(path);
			listing = listingOf(output);
			if (!output.url) throw new Error(outputNotice(output.state, output.reason) ?? 'The output has no download.');
			const a = document.createElement('a');
			a.href = output.url;
			a.download = `output-${order.slice(0, 8)}.tar.gz`;
			a.rel = 'noopener';
			a.click();
		} catch (err) {
			handlePromiseError(err, 'Could not download the output.');
		} finally {
			downloading = false;
		}
	}
</script>

<ContentCard title="Output" {subtitle}>
	{#snippet actions()}
		{#if outputState === 'stored' && listing && listing.loadable.length > 0}
			<a class="btn-secondary small" href={modelsHref}>Load model</a>
		{/if}
		{#if outputState === 'stored'}
			<button class="btn-primary small" type="button" onclick={download} disabled={downloading}>{downloading ? 'Asking…' : 'Download'}</button>
		{/if}
	{/snippet}
	{#if notice}<p class="notice muted">{notice}</p>{/if}
	{#if error}<p class="error" role="status">{error}</p>{/if}
	{#if outputState === 'stored' && listing}
		{#if listing.files.length === 0}
			<p class="notice muted">The job left nothing in /output.</p>
		{:else}
			<div class="table-scroll" {@attach fitTable}>
				<table class="data-table">
					<thead><tr><th>File</th><th class="right">Size</th></tr></thead>
					<tbody>
						{#each shown.items as f (f.path)}
							<tr>
								<td data-label="File" class="mono path">{f.path}</td>
								<td data-label="Size" class="num right">{formatBytes(f.bytes)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<Pager {shown} {paging} label="Pages of output files" />
			{#if listing.files_truncated}<p class="notice muted">The node listed only these; the download holds every file. A model past these is not offered to load.</p>{/if}
		{/if}
		<p class="notice muted">Downloads as one output.tar.gz. Each download asks for a fresh address, which works for a few minutes.</p>
	{/if}
</ContentCard>

<style>
	.small {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.notice {
		margin: 0;
		font-size: 0.82rem;
	}

	.error {
		margin: 0;
		font-size: 0.82rem;
		color: var(--color-danger);
	}

	.path {
		word-break: break-all;
	}
</style>
