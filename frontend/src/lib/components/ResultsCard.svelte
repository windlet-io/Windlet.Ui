<script lang="ts">
	import { browser } from '$app/env';
	import DOMPurify from 'dompurify';
	import { toast } from 'svelte-5-french-toast';
	import type { JobOutput, OrderResults } from '#lib/apiTypes.js';
	import { fetchOwn, OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { formatTime } from '#lib/format.js';
	import { accountHref } from '#lib/navItems.js';
	import { outputFilePath, readOutputFile, readsAlone } from '#lib/outputFile.js';
	import { imageMimeOf, renderResults, RESULTS_IMAGE_MAX_BYTES, RESULTS_IMAGES_MOST, RESULTS_MAX_BYTES, resultsBytesOf, readKeyOf, unreadNote } from '#lib/results.js';
	import { recheckSession } from '#lib/state/session.svelte.js';
	import ConfirmModal from './ConfirmModal.svelte';
	import ContentCard from './ContentCard.svelte';

	interface Props {
		path: string;
		accountId: string;
		order: string;
		outputState: string | null;
		setAt: string | null;
		ended: boolean;
	}

	let { path, accountId, order, outputState, setAt, ended }: Props = $props();

	let results = $state<OrderResults | null>(null);
	let busy = $state(false);
	let clearing = $state(false);
	let picker = $state<HTMLInputElement | null>(null);
	let body = $state<HTMLDivElement | null>(null);
	let readFor: string | undefined;
	let readPath: string | undefined;

	const html = $derived(browser && results?.markdown ? renderResults(results.markdown, DOMPurify) : '');
	const note = $derived(unreadNote(results?.unread ?? null));
	const subtitle = $derived(results?.source === 'set' ? `Added${results.set_at ? ` ${formatTime(results.set_at)}` : ''}, in place of any the run wrote` : 'From the results.md the run left in /output');

	async function read(): Promise<boolean> {
		try {
			results = await fetchOwn<OrderResults>(`${path}/results`);
			return true;
		} catch {
			return false;
		}
	}

	$effect(() => {
		const now = readKeyOf({ path, ended, outputState, setAt });
		if (now === readFor) return;
		readFor = now;
		if (path !== readPath) {
			readPath = path;
			results = null;
		}
		void read();
	});

	$effect(() => {
		if (!body || !html) return;
		const urls: string[] = [];
		let gone = false;
		const images = [...body.querySelectorAll<HTMLImageElement>('img[data-output-path]')];
		images.forEach((img, i) => {
			const file = img.dataset.outputPath ?? '';
			if (i >= RESULTS_IMAGES_MOST) return img.replaceWith(document.createTextNode(img.alt));
			void showImage(img, file).then((url) => {
				if (url === null) return img.isConnected && img.replaceWith(document.createTextNode(img.alt));
				if (gone) return URL.revokeObjectURL(url);
				urls.push(url);
				img.src = url;
			});
		});
		return () => {
			gone = true;
			urls.forEach((u) => URL.revokeObjectURL(u));
		};
	});

	async function showImage(img: HTMLImageElement, file: string): Promise<string | null> {
		const mime = imageMimeOf(file);
		if (!mime) return null;
		try {
			const output = await fetchOwn<JobOutput>(outputFilePath(`${path}/output`, file));
			if (!readsAlone(output.archive) || !output.file || output.file.bytes > RESULTS_IMAGE_MAX_BYTES) return null;
			return URL.createObjectURL(new Blob([await readOutputFile(output)], { type: mime }));
		} catch {
			return null;
		}
	}

	async function send(markdown: string) {
		busy = true;
		try {
			await postOwn(accountHref(accountId), { action: 'set-order-results', order, markdown });
			if (!(await read())) toast.error('The change was made, but the page could not read the results back: reload it.');
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			toast.error(err instanceof OwnFetchError && err.status < 500 ? err.message : 'The results may not have been saved: reload the page and try again.');
		} finally {
			busy = false;
		}
	}

	async function picked(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		if (file.size > RESULTS_MAX_BYTES) return void toast.error(`${file.name} is over 256 KiB, the most results can hold.`);
		const markdown = await file.text();
		if (markdown.length === 0 || resultsBytesOf(markdown) > RESULTS_MAX_BYTES) return void toast.error(`${file.name} is empty or over 256 KiB.`);
		await send(markdown);
	}
</script>

<input bind:this={picker} class="picker" type="file" accept=".md,text/markdown,text/plain" onchange={picked} />

{#if results?.markdown}
	<ContentCard title="Results" {subtitle}>
		{#snippet actions()}
			<button class="btn-secondary small" type="button" disabled={busy} onclick={() => picker?.click()}>{busy ? 'Saving…' : 'Replace'}</button>
			{#if results?.source === 'set'}
				<button class="btn-secondary small" type="button" disabled={busy} onclick={() => (clearing = true)}>Clear</button>
			{/if}
		{/snippet}
		<div class="results" bind:this={body}>{@html html}</div>
	</ContentCard>
	<ConfirmModal show={clearing} title="Clear these results?" confirmLabel="Clear" variant="danger" onconfirm={() => { clearing = false; void send(''); }} oncancel={() => (clearing = false)}>
		The results added to this order are deleted. A results.md the run left in its output shows again.
	</ConfirmModal>
{:else if results && ended}
	<div class="add">
		{#if note}
			<span class="unread">{note}</span>
		{/if}
		<button class="btn-secondary small" type="button" disabled={busy} onclick={() => picker?.click()}>{busy ? 'Saving…' : 'Add results'}</button>
	</div>
{/if}

<style>
	.picker {
		display: none;
	}

	.small {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.add {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 8px 12px;
	}

	.unread {
		flex: 1 1 16rem;
		font-size: 0.8rem;
		color: var(--color-text-lo);
	}

	.results {
		overflow-wrap: anywhere;
		line-height: 1.55;
		font-size: 0.9rem;
	}

	.results :global(:first-child) {
		margin-top: 0;
	}

	.results :global(:last-child) {
		margin-bottom: 0;
	}

	.results :global(h1),
	.results :global(h2),
	.results :global(h3),
	.results :global(h4) {
		margin: 1.1em 0 0.4em;
		line-height: 1.3;
		color: var(--color-text-hi);
	}

	.results :global(h1) {
		font-size: 1.25rem;
	}

	.results :global(h2) {
		font-size: 1.1rem;
	}

	.results :global(h3),
	.results :global(h4) {
		font-size: 0.95rem;
	}

	.results :global(p),
	.results :global(ul),
	.results :global(ol),
	.results :global(pre),
	.results :global(blockquote),
	.results :global(table) {
		margin: 0 0 0.8em;
	}

	.results :global(code) {
		font-family: var(--font-mono, monospace);
		font-size: 0.85em;
		background: var(--color-surface-subtle);
		padding: 1px 4px;
		border-radius: 4px;
	}

	.results :global(pre) {
		overflow-x: auto;
		padding: 10px 12px;
		background: var(--color-surface-subtle);
		border-radius: 6px;
	}

	.results :global(pre code) {
		padding: 0;
		background: none;
	}

	.results :global(blockquote) {
		padding-left: 12px;
		border-left: 3px solid var(--color-border);
		color: var(--color-text-lo);
	}

	.results :global(table) {
		display: block;
		overflow-x: auto;
		border-collapse: collapse;
	}

	.results :global(th),
	.results :global(td) {
		padding: 6px 10px;
		border: 1px solid var(--color-border);
		text-align: left;
	}

	.results :global(img) {
		display: block;
		max-width: 100%;
		height: auto;
		border-radius: 6px;
	}

	.results :global(img:not([src])) {
		display: none;
	}

	.results :global(a) {
		color: var(--color-accent);
	}
</style>
