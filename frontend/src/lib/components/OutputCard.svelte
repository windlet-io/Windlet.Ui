<script lang="ts">
	import type { JobOutput, OutputState } from '#lib/apiTypes.js';
	import { fetchOwn } from '#lib/fetchOwn.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatBytes, formatNumber } from '#lib/format.js';
	import { handlePromiseError } from '#lib/handlePromiseError.js';
	import { listingOf, outputNotice, outputOffers, type OutputListing } from '#lib/output.js';
	import { archiveNameOf, fileNameOf, outputFilePath, readOutputFile, readsAlone } from '#lib/outputFile.js';
	import { Paging } from '#lib/state/paging.svelte.js';
	import ContentCard from './ContentCard.svelte';
	import ExpiryControl from './ExpiryControl.svelte';
	import Pager from './Pager.svelte';

	interface Props {
		path: string;
		order: string;
		outputState: OutputState;
		modelsHref: string;
		storagePath: string;
	}

	let { path, order, outputState, modelsHref, storagePath }: Props = $props();

	let listing = $state<OutputListing | null>(null);
	let error = $state('');
	let downloading = $state(false);
	let fetching = $state<string | null>(null);
	let readFor: OutputState | null = null;

	const READS: ReadonlySet<OutputState> = new Set(['stored', 'failed', 'forgotten']);

	const paging = new Paging('output-files');
	const shown = $derived(paging.of(listing?.files ?? []));
	const notice = $derived(outputState === 'forgotten' && !listing ? null : outputNotice(outputState, listing?.reason ?? null, Boolean(listing?.store)));
	const own = $derived(listing?.store ?? null);
	const offers = $derived(outputOffers(outputState, listing));
	const alone = $derived(offers.download && readsAlone(listing?.archive));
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
		if (now === readFor || !READS.has(now)) return;
		readFor = now;
		listing = null;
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
			a.download = archiveNameOf(order, output.archive);
			a.rel = 'noopener';
			a.click();
		} catch (err) {
			handlePromiseError(err, 'Could not download the output.');
		} finally {
			downloading = false;
		}
	}

	async function downloadFile(file: string) {
		if (fetching) return;
		fetching = file;
		try {
			const blob = await readOutputFile(await fetchOwn<JobOutput>(outputFilePath(path, file)));
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = fileNameOf(file);
			a.click();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
		} catch (err) {
			handlePromiseError(err, `Could not download ${fileNameOf(file)}.`);
		} finally {
			fetching = null;
		}
	}
</script>

<ContentCard title="Output" {subtitle}>
	{#snippet actions()}
		{#if offers.load}
			<a class="btn-secondary small" href={modelsHref}>Load model</a>
		{/if}
		{#if offers.download}
			<button class="btn-primary small" type="button" onclick={download} disabled={downloading}>{downloading ? 'Asking…' : 'Download'}</button>
		{/if}
	{/snippet}
	{#if notice}<p class="notice muted">{notice}</p>{/if}
	{#if offers.expiry && listing}
		<ExpiryControl path={storagePath} target={{ order }} expiresAt={listing.expires_at ?? null} expiry={listing.expiry} onchanged={() => read(outputState)} />
	{/if}
	{#if error}<p class="error" role="status">{error}</p>{/if}
	{#if outputState === 'stored' && listing}
		{#if listing.files.length === 0}
			<p class="notice muted">The job left nothing in /output.</p>
		{:else}
			<div class="table-scroll" {@attach fitTable}>
				<table class="data-table">
					<thead><tr><th>File</th><th class="right">Size</th>{#if alone}<th class="right" aria-label="Download"></th>{/if}</tr></thead>
					<tbody>
						{#each shown.items as f (f.path)}
							<tr>
								<td data-label="File" class="mono path">{f.path}</td>
								<td data-label="Size" class="num right">{formatBytes(f.bytes)}</td>
								{#if alone}
									<td class="right">
										<button class="btn-secondary small" type="button" onclick={() => downloadFile(f.path)} disabled={fetching !== null} aria-label={`Download ${f.path}`}>{fetching === f.path ? 'Reading…' : 'Download'}</button>
									</td>
								{/if}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<Pager {shown} {paging} label="Pages of output files" />
			{#if listing.files_truncated}<p class="notice muted">The node listed only these; {own ? "the archive in your team's store holds every file." : 'the download holds every file. A model past these is not offered to load.'}</p>{/if}
		{/if}
		{#if !own}
			<p class="notice muted">{alone ? "Download takes every file as one output.tar; a file's own Download reads just that file." : 'Downloads as one output.tar.gz, read whole only.'} Each download asks for a fresh address, which works for a few minutes.</p>
		{/if}
	{/if}
	{#if own && listing && (outputState === 'stored' || outputState === 'forgotten')}
		<p class="notice muted">Kept in your team's own store, which Windlet cannot read: <span class="mono path">{own.key}</span> in <span class="mono path">{own.url}</span>. Read it there with your team's key.{#if listing.sha256} SHA-256 <span class="mono path">{listing.sha256}</span>.{/if}</p>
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
