<script lang="ts">
	import { tick } from 'svelte';
	import type { Menu, Order, OrderTemplate } from '#lib/apiTypes.js';
	import { orderableMenu } from '#lib/menu.js';
	import { accountHref } from '#lib/navItems.js';
	import { pickable, SIZE_DRAG_TYPE } from '#lib/orderForm.js';
	import { ORDERS_PER_PAGE, paged } from '#lib/paging.js';
	import { sizeDrag } from '#lib/state/sizeDrag.svelte.js';
	import ContentCard from './ContentCard.svelte';
	import EmptyState from './EmptyState.svelte';
	import OrderPicker from './OrderPicker.svelte';
	import OrderTable from './OrderTable.svelte';
	import Pager from './Pager.svelte';
	import ViewToggle from './ViewToggle.svelte';

	interface Props {
		accountId: string;
		live: Order[];
		ended: Order[];
		menu: Menu | null;
		templates: OrderTemplate[];
		picked: string | null;
		onpick: (size: string | null) => void;
		onplaced: () => void;
	}

	let { accountId, live, ended, menu, templates, picked, onpick, onplaced }: Props = $props();

	let tab = $state('live');
	let over = $state(false);
	let dropZone = $state<HTMLElement>();
	let livePage = $state(1);
	let endedPage = $state(1);

	const liveShown = $derived(paged(live, livePage, ORDERS_PER_PAGE));
	const endedShown = $derived(paged(ended, endedPage, ORDERS_PER_PAGE));
	const orderable = $derived(orderableMenu(menu));
	const size = $derived(picked ? (orderable?.menu.sizes.find((s) => s.name === picked) ?? null) : null);
	const anyOffered = $derived(orderable?.menu.sizes.some(pickable) ?? false);

	$effect(() => {
		livePage = liveShown.page;
		endedPage = endedShown.page;
	});

	$effect(() => {
		if (!picked) return;
		void tick().then(() => dropZone?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
	});

	function dragOver(e: DragEvent) {
		if (!e.dataTransfer?.types.includes(SIZE_DRAG_TYPE)) return;
		e.preventDefault();
		e.dataTransfer.dropEffect = 'copy';
		over = true;
	}

	function drop(e: DragEvent) {
		const name = e.dataTransfer?.getData(SIZE_DRAG_TYPE);
		over = false;
		sizeDrag.name = null;
		if (!name) return;
		e.preventDefault();
		onpick(name);
	}
</script>

<div
	class="drop"
	class:target={sizeDrag.name !== null}
	class:over
	role="region"
	aria-label="Orders: drop a size from the menu here"
	bind:this={dropZone}
	ondragenter={dragOver}
	ondragover={dragOver}
	ondragleave={(e) => {
		if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) over = false;
	}}
	ondrop={drop}
>
<ContentCard
	title="Orders"
	info
	collapsible
	open={size !== null || sizeDrag.name !== null}
	subtitle={tab === 'live' ? 'Orders that have not ended. Open one for its logs and cost.' : 'Orders that finished, failed, stopped or were lost. Open one for its logs, cost and output.'}
	actions={toggle}
>
	<div class="panel">
		{#if size && orderable}
			{#key size.name}
				<OrderPicker
					{size}
					menu={orderable.menu}
					{templates}
					path={accountHref(accountId)}
					oncancel={() => onpick(null)}
					onplaced={() => {
						onpick(null);
						tab = 'live';
						livePage = 1;
						onplaced();
					}}
				/>
			{/key}
		{:else if tab === 'live' && live.length === 0}
			<EmptyState title="No order running" description={anyOffered ? 'Drag a size from the menu here, or tap one.' : 'No size is on offer right now. When one is, drag it here from the menu, or tap it.'} />
		{:else}
			{#if tab === 'live'}
				<OrderTable orders={liveShown.items} showStop hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} />
				<Pager shown={liveShown} label="Pages of live orders" onpage={(page) => (livePage = page)} />
			{:else if ended.length === 0}
				<EmptyState title="Nothing has ended yet" />
			{:else}
				<OrderTable orders={endedShown.items} hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} />
				<Pager shown={endedShown} label="Pages of ended orders" onpage={(page) => (endedPage = page)} />
			{/if}
		{/if}
	</div>
</ContentCard>
	{#if sizeDrag.name}<div class="drop-hint" aria-hidden="true">Drop to order {sizeDrag.name}</div>{/if}
</div>

{#snippet toggle()}
	<ViewToggle
		views={[
			{ id: 'live', label: 'Live', count: live.length, pending: live.length > 0 },
			{ id: 'ended', label: 'Ended', count: ended.length }
		]}
		bind:active={tab}
		label="Show the orders"
		hash
		remember="orders-view"
	/>
{/snippet}

<style>
	.panel {
		margin-top: 12px;
	}

	.drop {
		position: relative;
		min-width: 0;
		border-radius: var(--radius-card);
	}

	.drop.target {
		outline: 2px dashed var(--color-success);
		outline-offset: 2px;
	}

	.drop.over {
		outline-style: solid;
	}

	.drop-hint {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-card);
		background: var(--color-card-bg);
		font-weight: 600;
		color: var(--color-success);
		pointer-events: none;
	}
</style>
