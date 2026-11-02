<script lang="ts">
	import type { Cash } from '#lib/apiTypes.js';
	import { cashNow } from '#lib/cash.js';
	import { fetchOwn, OwnFetchError } from '#lib/fetchOwn.js';
	import { formatMoney } from '#lib/format.js';
	import { accountHref } from '#lib/navItems.js';
	import { live } from '#lib/state/live.svelte.js';

	let { accountId }: { accountId: string } = $props();

	let cash = $state.raw<Cash | null>(null);
	let readFor = '';

	$effect(() => {
		const path = accountHref(accountId, 'cash');
		void live.opened;
		if (readFor !== accountId) {
			readFor = accountId;
			cash = null;
		}
		let current = true;
		fetchOwn<Cash>(path).then(
			(read) => {
				if (current) cash = read;
			},
			(err) => {
				if (current && err instanceof OwnFetchError && (err.status === 401 || err.status === 403)) cash = null;
			}
		);
		return () => {
			current = false;
		};
	});

	const shown = $derived(cashNow(cash, live.cash));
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
