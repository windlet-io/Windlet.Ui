<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { formatBytes, formatDate } from '#lib/format.js';
	import { handlePromiseError } from '#lib/handlePromiseError.js';
	import { LOGS_PAGE, logFileText, SHOWN_LINES } from '#lib/jobLogs.js';
	import { endsOf } from '#lib/liveFold.js';
	import { LogsFollower } from '#lib/jobLogs.svelte.js';
	import { live } from '#lib/state/live.svelte.js';
	import EmptyState from './EmptyState.svelte';

	interface Props {
		path: string;
		order: string;
		before?: string | null;
	}

	let { path, order, before = null }: Props = $props();

	let stuck = $state(true);
	let earlierBusy = $state(false);
	let downloading = $state(false);
	let box: HTMLPreElement | undefined = $state();

	const logs = new LogsFollower(() => path, (tail) => {
		if (tail || stuck) void toEnd();
	});

	const lines = $derived(logs.lines);
	const first = $derived(lines[0]?.seq ?? null);
	const hasEarlier = $derived(first !== null && first > 0);
	const roomForEarlier = $derived(lines.length <= SHOWN_LINES - LOGS_PAGE);

	async function toEnd() {
		await tick();
		if (box) box.scrollTop = box.scrollHeight;
	}

	onMount(() => {
		void logs.start().then(() => logs.hear(live.orderLogs[order]));
	});

	$effect(() => {
		const heard = live.orderLogs[order];
		untrack(() => logs.hear(heard));
	});

	let seenEnds = untrack(() => endsOf(live.facts, order));
	$effect(() => {
		const ends = endsOf(live.facts, order);
		if (ends <= seenEnds) return;
		seenEnds = ends;
		untrack(() => void logs.ended());
	});

	let seenOpen = untrack(() => live.opened);
	$effect(() => {
		const opened = live.opened;
		if (opened <= seenOpen) return;
		seenOpen = opened;
		untrack(() => void logs.catchUp());
	});

	onDestroy(() => {
		logs.dispose();
	});

	function onScroll() {
		if (box) stuck = box.scrollHeight - box.scrollTop - box.clientHeight < 24;
	}

	async function earlier() {
		if (first === null || earlierBusy) return;
		earlierBusy = true;
		try {
			const found = await logs.readEarlier(first);
			const height = box?.scrollHeight ?? 0;
			logs.keepEarlier(found);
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
			const all = await logs.all();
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
			{#if logs.loading}
				<span class="muted">Reading the logs…</span>
			{:else if logs.complete}
				<span class="chip neutral">Complete</span>
			{:else if logs.stopped}
				<span class="chip neutral">Stopped</span>
				<button class="btn-secondary small" type="button" onclick={() => void logs.again().then(() => logs.hear(live.orderLogs[order]))}>Try again</button>
			{:else}
				<span class="status-dot success live" aria-hidden="true"></span><span>Following</span>
			{/if}
			{#if logs.dropped > 0}<span class="chip warning">{formatBytes(logs.dropped)} dropped past the run's bound</span>{/if}
			{#if logs.keptUntil}<span class="muted kept">kept until {formatDate(logs.keptUntil)}</span>{/if}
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

	{#if logs.error}<p class="error" role="status">{logs.error}</p>{/if}

	{#if !logs.loading && lines.length === 0}
		{#if before && !logs.stopped}
			<EmptyState title="No lines" description={before} />
		{:else if logs.complete}
			<EmptyState title="The workload wrote nothing" description="Nothing reached its standard output or error." />
		{:else if logs.stopped}
			<EmptyState title="Not followed" description="The logs could not be read; try again." />
		{:else}
			<EmptyState title="No lines yet" description="What the workload writes shows up here as it is sent." />
		{/if}
	{:else if lines.length > 0}
		<pre class="log" bind:this={box} onscroll={onScroll} role="log" aria-live="off" aria-label="The workload's output">{#each lines as l (l.seq)}<span class:err={l.stream === 'err'}>{l.text}</span>{/each}</pre>
		{#if !stuck && !logs.complete}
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
