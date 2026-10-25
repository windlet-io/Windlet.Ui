<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import type { JobLogLine, JobLogs } from '#lib/apiTypes.js';
	import { fetchOwn, OwnFetchError } from '#lib/fetchOwn.js';
	import { formatBytes, formatDate } from '#lib/format.js';
	import { handlePromiseError } from '#lib/handlePromiseError.js';
	import { caughtUp, FOLLOW_WAIT_SECONDS, LOGS_PAGE, logFileText, mergeLines, readAll, readEarlier, SHOWN_LINES, whenUnread, type PageReader } from '#lib/jobLogs.js';
	import { recheckSession } from '#lib/state/session.svelte.js';
	import EmptyState from './EmptyState.svelte';

	interface Props {
		path: string;
		order: string;
	}

	let { path, order }: Props = $props();

	let lines = $state<JobLogLine[]>([]);
	let next = $state(-1);
	let complete = $state(false);
	let dropped = $state(0);
	let keptUntil = $state<string | null>(null);
	let loading = $state(true);
	let error = $state('');
	let stopped = $state(false);
	let stuck = $state(true);
	let earlierBusy = $state(false);
	let downloading = $state(false);
	let box: HTMLPreElement | undefined = $state();
	let alive = true;
	let tailed = false;

	const first = $derived(lines[0]?.seq ?? null);
	const hasEarlier = $derived(first !== null && first > 0);
	const roomForEarlier = $derived(lines.length <= SHOWN_LINES - LOGS_PAGE);

	const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
	const pageOf: PageReader = (after, limit) => fetchOwn<JobLogs>(`${path}?after=${after}&limit=${limit}`);

	function take(page: JobLogs, tail = false) {
		lines = mergeLines(lines, page.lines);
		if (page.lines.length > 0) next = Math.max(next, page.next);
		complete = caughtUp(page, LOGS_PAGE, tail);
		dropped = page.dropped_bytes;
		keptUntil = page.kept_until;
	}

	async function toEnd() {
		await tick();
		if (box) box.scrollTop = box.scrollHeight;
	}

	async function read(url: string): Promise<JobLogs | null> {
		while (alive) {
			try {
				const page = await fetchOwn<JobLogs>(url);
				error = '';
				return alive ? page : null;
			} catch (err) {
				if (!alive) return null;
				const verdict = whenUnread(err instanceof OwnFetchError ? err.status : null);
				if (verdict === 'session') {
					void recheckSession();
					error = 'Sign in again to follow the logs.';
					stopped = true;
					return null;
				}
				if (verdict === 'stop') {
					error = err instanceof Error ? err.message : 'Could not read the logs.';
					stopped = true;
					return null;
				}
				error = 'Lost the logs for a moment; trying again.';
				await pause(5000);
			}
		}
		return null;
	}

	async function follow() {
		while (alive && !complete) {
			const page = await read(`${path}?after=${next}&limit=${LOGS_PAGE}&wait=${FOLLOW_WAIT_SECONDS}`);
			if (!page) return;
			const stick = stuck;
			take(page);
			if (stick && page.lines.length > 0) void toEnd();
			if (page.lines.length === 0 && !page.complete) await pause(2000);
		}
	}

	async function start() {
		stopped = false;
		if (!tailed) {
			loading = true;
			const tail = await read(`${path}?from=end&limit=${LOGS_PAGE}`);
			loading = false;
			if (!tail) return;
			tailed = true;
			take(tail, true);
			void toEnd();
		}
		void follow();
	}

	function again() {
		error = '';
		void start();
	}

	onMount(() => {
		void start();
	});

	onDestroy(() => {
		alive = false;
	});

	function onScroll() {
		if (box) stuck = box.scrollHeight - box.scrollTop - box.clientHeight < 24;
	}

	async function earlier() {
		if (first === null || earlierBusy) return;
		earlierBusy = true;
		try {
			const found = await readEarlier(pageOf, first);
			const height = box?.scrollHeight ?? 0;
			lines = mergeLines(found, lines, SHOWN_LINES + LOGS_PAGE);
			await tick();
			if (box) box.scrollTop += box.scrollHeight - height;
		} catch (err) {
			handlePromiseError(err, 'Could not read the earlier lines.');
		} finally {
			earlierBusy = false;
		}
	}

	async function download() {
		if (downloading) return;
		downloading = true;
		try {
			const all = await readAll(pageOf);
			const url = URL.createObjectURL(new Blob([logFileText(all)], { type: 'text/plain;charset=utf-8' }));
			const a = document.createElement('a');
			a.href = url;
			a.download = `order-${order.slice(0, 8)}.log`;
			a.click();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
		} catch (err) {
			handlePromiseError(err, 'Could not download the logs.');
		} finally {
			downloading = false;
		}
	}
</script>

<div class="logs">
	<div class="bar">
		<span class="state">
			{#if loading}
				<span class="muted">Reading the logs…</span>
			{:else if complete}
				<span class="chip neutral">Complete</span>
			{:else if stopped}
				<span class="chip neutral">Stopped</span>
				<button class="btn-secondary small" type="button" onclick={again}>Try again</button>
			{:else}
				<span class="status-dot success live" aria-hidden="true"></span><span>Following</span>
			{/if}
			{#if dropped > 0}<span class="chip warning">{formatBytes(dropped)} dropped past the run's bound</span>{/if}
			{#if keptUntil}<span class="muted kept">kept until {formatDate(keptUntil)}</span>{/if}
		</span>
		<span class="actions">
			{#if hasEarlier}
				<button class="btn-secondary small" type="button" onclick={earlier} disabled={earlierBusy || !roomForEarlier} title={roomForEarlier ? '' : 'Download for the whole log'}>
					{earlierBusy ? 'Reading…' : 'Earlier lines'}
				</button>
			{/if}
			<button class="btn-secondary small" type="button" onclick={download} disabled={downloading || lines.length === 0}>{downloading ? 'Downloading…' : 'Download'}</button>
		</span>
	</div>

	{#if error}<p class="error" role="status">{error}</p>{/if}

	{#if !loading && lines.length === 0}
		{#if complete}
			<EmptyState title="The workload wrote nothing" description="Nothing reached its standard output or error." />
		{:else if stopped}
			<EmptyState title="Not followed" description="The logs could not be read; try again." />
		{:else}
			<EmptyState title="No lines yet" description="What the workload writes shows up here as its node sends it, every couple of seconds." />
		{/if}
	{:else if lines.length > 0}
		<pre class="log" bind:this={box} onscroll={onScroll} role="log" aria-live="off" aria-label="The workload's output">{#each lines as l (l.seq)}<span class:err={l.stream === 'err'}>{l.text}</span>{/each}</pre>
		{#if !stuck && !complete}
			<button class="btn-secondary small jump" type="button" onclick={toEnd}>Jump to the newest</button>
		{/if}
	{/if}
</div>

<style>
	.logs {
		display: grid;
		gap: 8px;
		min-width: 0;
	}

	.bar {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
	}

	.state,
	.actions {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		font-size: 0.82rem;
	}

	.kept {
		font-size: 0.78rem;
	}

	.small {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.error {
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-warning);
	}

	.log {
		margin: 0;
		max-height: 60vh;
		min-height: 160px;
		overflow: auto;
		padding: 10px 12px;
		box-sizing: border-box;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--color-canvas);
		color: var(--color-text-hi);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		line-height: 1.5;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.err {
		color: var(--color-danger);
	}

	.jump {
		justify-self: end;
	}

	@media (min-width: 768px) {
		.log {
			font-size: 0.8rem;
		}
	}
</style>
