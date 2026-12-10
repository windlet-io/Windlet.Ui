<script lang="ts">
	import { toast } from 'svelte-5-french-toast';
	import type { JobOutput, OrderResults } from '#lib/apiTypes.js';
	import { fetchOwn, OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { formatTime } from '#lib/format.js';
	import { accountHref } from '#lib/navItems.js';
	import { outputFilePath, readOutputFile, readsAlone } from '#lib/outputFile.js';
	import { imageMimeOf, RESULTS_IMAGE_MAX_BYTES, RESULTS_MAX_BYTES, resultsBytesOf, readKeyOf, unreadNote } from '#lib/results.js';
	import { recheckSession } from '#lib/state/session.svelte.js';
	import ConfirmModal from './ConfirmModal.svelte';
	import ContentCard from './ContentCard.svelte';
	import ResultsBody from './ResultsBody.svelte';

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
	let readFor: string | undefined;
	let readPath: string | undefined;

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

	async function showImage(file: string): Promise<string | null> {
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
		<ResultsBody markdown={results.markdown} imageOf={showImage} />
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
</style>
