<script lang="ts">
	import type { Order } from '#lib/apiTypes.js';
	import { argsText, inputLinkOf } from '#lib/orderRows.js';

	let { order, accountId }: { order: Pick<Order, 'image' | 'args' | 'inputs'>; accountId: string } = $props();

	const inputs = $derived([...new Set(order.inputs ?? [])].map((key) => inputLinkOf(accountId, key)));
</script>

{#if order.image || argsText(order.args) || inputs.length > 0}
	<p class="ran muted">
		{#if order.image}<span>Image <span class="mono what">{order.image}</span></span>{/if}
		{#if argsText(order.args)}<span>Args <span class="mono what">{argsText(order.args)}</span></span>{/if}
		{#if inputs.length > 0}
			<span>
				Inputs
				{#each inputs as input, i (input.key)}
					{#if input.href}<a class="mono" href={input.href} title={input.title}>{input.label}</a>{:else}<span class="mono" title={input.title}>{input.label}</span>{/if}{i < inputs.length - 1 ? ', ' : ''}
				{/each}
			</span>
		{/if}
	</p>
{/if}

<style>
	.ran {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 16px;
		margin: 0;
		font-size: 0.82rem;
	}

	.what {
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	a {
		color: var(--color-text-hi);
		overflow-wrap: anywhere;
	}

	a:hover {
		color: var(--color-accent);
	}
</style>
