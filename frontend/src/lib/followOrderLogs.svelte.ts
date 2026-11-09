import { onDestroy, onMount, untrack } from 'svelte';
import type { LogsFollower } from './jobLogs.svelte';
import { endsOf } from './liveFold';
import { live } from './state/live.svelte';

export function followOrderLogs(logs: LogsFollower, order: () => string): void {
	onMount(() => {
		void logs.start().then(() => logs.hear(live.orderLogs[order()]));
	});

	$effect(() => {
		const heard = live.orderLogs[order()];
		untrack(() => logs.hear(heard));
	});

	let seenEnds = untrack(() => endsOf(live.facts, order()));
	$effect(() => {
		const ends = endsOf(live.facts, order());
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
}
