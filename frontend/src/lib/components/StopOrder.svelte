<script lang="ts">
	import { toast } from 'svelte-5-french-toast';
	import type { Order } from '#lib/apiTypes.js';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { accountHref } from '#lib/navItems.js';
	import { recheckSession } from '#lib/state/session.svelte.js';
	import { stopAsk } from '#lib/stopOrder.js';
	import ConfirmModal from './ConfirmModal.svelte';

	let { accountId, order }: { accountId: string; order: Pick<Order, 'order' | 'phase'> } = $props();

	let asking = $state(false);
	let busy = $state(false);
	let sent = $state(false);
	const asked = $derived(stopAsk(order));

	async function stop() {
		asking = false;
		if (busy || sent) return;
		busy = true;
		try {
			await postOwn(accountHref(accountId), { action: 'stop-job', order: order.order });
			sent = true;
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			toast.error(err instanceof OwnFetchError && err.status < 500 ? err.message : 'The stop may not have reached the platform: reload the page and try again.');
		} finally {
			busy = false;
		}
	}
</script>

<button type="button" class="btn-secondary stop" disabled={busy || sent} onclick={() => (asking = true)}>{sent ? 'Stopping' : busy ? 'Stopping…' : 'Stop'}</button>

<ConfirmModal show={asking} title={asked.title} confirmLabel={asked.confirmLabel} variant="danger" onconfirm={() => void stop()} oncancel={() => (asking = false)}>
	{asked.says}
</ConfirmModal>

<style>
	.stop {
		padding: 5px 10px;
		font-size: 0.78rem;
	}
</style>
