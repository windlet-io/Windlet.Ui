<script lang="ts">
	import { tick } from 'svelte';
	import type { Menu, Order, OrderTemplate, WorkspaceMember } from '#lib/apiTypes.js';
	import { pickOfDrag, targetOf, type OrderPick } from '#lib/catalogue.js';
	import { orderableMenu, quotesPrices } from '#lib/menu.js';
	import { accountHref } from '#lib/navItems.js';
	import { emailsOf } from '#lib/orderRows.js';
	import { pickable, SIZE_DRAG_TYPE } from '#lib/orderForm.js';
	import { Paging } from '#lib/state/paging.svelte.js';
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
		picked: OrderPick | null;
		members?: WorkspaceMember[];
		me?: string | null;
		onpick: (pick: OrderPick | null) => void;
		onplaced: () => void;
	}

	let { accountId, live, ended, menu, templates, picked, members = [], me = null, onpick, onplaced }: Props = $props();

	const emails = $derived(emailsOf(members));

	let tab = $state('live');
	let over = $state(false);
	let dropZone = $state<HTMLElement>();
	const livePaging = new Paging('orders-live');
	const endedPaging = new Paging('orders-ended');

	const liveShown = $derived(livePaging.of(live));
	const endedShown = $derived(endedPaging.of(ended));

	$effect(() => {
		livePaging.page = liveShown.page;
		endedPaging.page = endedShown.page;
	});
	const orderable = $derived(orderableMenu(menu));
	const target = $derived(picked && orderable ? targetOf(orderable.menu, picked) : null);
	const anyOffered = $derived(!!orderable && ([...orderable.menu.sizes, ...(orderable.menu.offers ?? [])].some(pickable) || (orderable.menu.own_models ?? []).some((m) => m.devices > 0)));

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
		const pick = pickOfDrag(e.dataTransfer?.getData(SIZE_DRAG_TYPE));
		over = false;
		sizeDrag.name = null;
		if (!pick) return;
		e.preventDefault();
		onpick(pick);
	}
</script>

<div
	class="drop"
	class:target={sizeDrag.name !== null}
	class:over
	role="region"
	aria-label="Orders: drop a row of the menu here"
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
	open={target !== null || sizeDrag.name !== null}
	subtitle={tab === 'live' ? `Orders that have not ended. Open one for its logs${quotesPrices(menu) ? ' and cost' : ''}.` : `Orders that finished, failed, stopped or were lost. Open one for its logs, ${quotesPrices(menu) ? 'cost and ' : ''}output.`}
	actions={toggle}
>
	<div class="panel">
		{#if target && orderable}
			{#key `${picked?.kind}:${picked?.id}`}
				<OrderPicker
					{target}
					menu={orderable.menu}
					{templates}
					path={accountHref(accountId)}
					oncancel={() => onpick(null)}
					onplaced={() => {
						onpick(null);
						tab = 'live';
						livePaging.page = 1;
						onplaced();
					}}
				/>
			{/key}
		{:else if tab === 'live' && live.length === 0}
			<EmptyState title="No order running" description={anyOffered ? 'Tap Order on a card below, or run a template from the Playground.' : 'No card is up to take an order right now. Once one is, tap its Order below.'} />
		{:else}
			{#if tab === 'live'}
				<OrderTable orders={liveShown.items} stopIn={accountId} {emails} {me} hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} />
				<Pager shown={liveShown} paging={livePaging} label="Pages of live orders" />
			{:else if ended.length === 0}
				<EmptyState title="Nothing has ended yet" />
			{:else}
				<OrderTable orders={endedShown.items} {emails} {me} hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} />
				<Pager shown={endedShown} paging={endedPaging} label="Pages of ended orders" />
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
		prefer={live.length > 0 ? 'live' : undefined}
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
