<script lang="ts">
	import { untrack } from 'svelte';
	import type { Cash } from '#lib/apiTypes.js';
	import { cashNow, heldAfterFailure, heldFor, type HeldCash } from '#lib/cash.js';
	import { fetchOwn } from '#lib/fetchOwn.js';
	import { formatMoney } from '#lib/format.js';
	import { accountHref } from '#lib/navItems.js';
	import { connectLive, live } from '#lib/state/live.svelte.js';

	let { accountId }: { accountId: string } = $props();

	let held = $state.raw<HeldCash | null>(null);

	$effect(() => {
		const id = accountId;
		untrack(() => connectLive(id));
	});

	$effect(() => {
		const id = accountId;
		void live.opened;
		let current = true;
		fetchOwn<Cash>(accountHref(id, 'cash')).then(
			(read) => {
				if (current) held = { accountId: id, read };
			},
			(err) => {
				if (current) held = heldAfterFailure(held, err);
			}
		);
		return () => {
			current = false;
		};
	});

	const shown = $derived(cashNow(heldFor(held, accountId), live.cash));
</script>

{#if shown}
	{@const amount = formatMoney(shown.amount, shown.currency)}
	<a class="cash" class:owing={shown.amount < 0} href={accountHref(accountId, 'bill')} aria-label={`Cash available: ${amount}. Open the bill.`}>
		<span class="label">Cash</span>
		<span class="amount">{amount}</span>
	</a>
{/if}

<style>
	.cash {
		display: inline-flex;
		align-items: baseline;
		gap: 6px;
		padding: 7px 10px;
		border-radius: 999px;
		font-size: 0.85rem;
		white-space: nowrap;
		color: var(--color-text-med);
		text-decoration: none;
	}

	.cash:hover,
	.cash:focus-visible {
		background: var(--color-surface-hover);
	}

	.label {
		display: none;
	}

	.amount {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		color: var(--color-accent);
	}

	.owing .amount {
		color: var(--color-danger);
	}

	@container header (min-width: 480px) {
		.label {
			display: inline;
		}
	}
</style>
