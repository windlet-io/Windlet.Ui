<script lang="ts">
	import { page } from '$app/state';
	import type { Receipt } from '#lib/apiTypes.js';
	import { formatPrice } from '#lib/format.js';
	import { atNoPrice, onOwnMachines, ownCard, receiptView, unpricedName } from '#lib/receipt.js';
	import { quotedNow } from '#lib/state/live.svelte.js';
	import { machinesHere } from '#lib/state/workspaces.svelte.js';

	let { receipt }: { receipt: Receipt } = $props();

	const r = $derived(receiptView(receipt));
	const own = $derived(onOwnMachines(receipt));
	const card = $derived(ownCard(receipt));
	const free = $derived(atNoPrice(receipt));
	const quoted = $derived(quotedNow());
</script>

{#if own}
	{#if card}<span class="model">{card}</span>{' '}{/if}on {machinesHere(page.url.pathname)}
{:else if !quoted}
	<span class:mono={r.kind === 'size'} class:model={r.kind === 'placed'}>{unpricedName(r)}</span>
{:else if free && r.kind === 'size'}
	<span class="mono">{r.size}</span> at no price
{:else if free && r.kind === 'placed'}
	<span class="model">{r.model}</span> at no price
{:else if r.kind === 'size'}
	<span class="mono">{r.size}</span> at {formatPrice(r.perSecond, r.currency)}/s
{:else if r.kind === 'placed'}
	<span class="model">{r.model}</span> at <span title={`${formatPrice(r.perSecond, r.currency)}/s`}>{formatPrice(r.perHour, r.currency)}/h</span>
{:else}
	<span title={`It takes ${r.models.join(', ')}, at the price of the card it is placed on`}>up to <span title={`${formatPrice(r.mostPerSecond, r.currency)}/s`}>{formatPrice(r.mostPerHour, r.currency)}/h</span>, when placed</span>
{/if}

<style>
	.model {
		font-weight: 600;
		color: var(--color-text-hi);
	}
</style>
