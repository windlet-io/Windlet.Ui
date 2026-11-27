<script lang="ts">
	import { tick } from 'svelte';
	import type { Menu, Order, OrderTemplate, WorkspaceMember } from '#lib/apiTypes.js';
	import { pickOfDrag, targetOf, type OrderPick } from '#lib/catalogue.js';
	import { orderableMenu, quotesPrices } from '#lib/menu.js';
	import { accountHref } from '#lib/navItems.js';
	import { emailsOf, placedBy } from '#lib/orderRows.js';
	import { LAST_CHANGED_FIRST, nextSort, ordersShown, sortOf, sortText, type OrderColumn, type OrderSort } from '#lib/orderSort.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { readText, writeChoice } from '#lib/state/remembered.js';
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

	let query = $state('');
	let liveSort = $state<OrderSort>(sortOf(readText('orders-sort:live')));
	let endedSort = $state<OrderSort>(sortOf(readText('orders-sort:ended')));
	const whoOf = (o: Order) => placedBy(o, emails, me)?.who ?? null;
	const liveRows = $derived(ordersShown(live, query, liveSort, whoOf, clock.now));
	const endedRows = $derived(ordersShown(ended, query, endedSort, whoOf, clock.now));
	const liveShown = $derived(livePaging.of(liveRows));
	const endedShown = $derived(endedPaging.of(endedRows));
	const listed = $derived(tab === 'live' ? live.length : ended.length);
	const shownSort = $derived(tab === 'live' ? liveSort : endedSort);

	function sortLive(column: OrderColumn) {
		liveSort = nextSort(liveSort, column);
		writeChoice('orders-sort:live', sortText(liveSort));
		livePaging.page = 1;
	}

	function sortEnded(column: OrderColumn) {
		endedSort = nextSort(endedSort, column);
		writeChoice('orders-sort:ended', sortText(endedSort));
		endedPaging.page = 1;
	}

	function sortByChange() {
		if (tab === 'live') {
			liveSort = LAST_CHANGED_FIRST;
			writeChoice('orders-sort:live', sortText(liveSort));
			livePaging.page = 1;
		} else {
			endedSort = LAST_CHANGED_FIRST;
			writeChoice('orders-sort:ended', sortText(endedSort));
			endedPaging.page = 1;
		}
	}

	function search(text: string) {
		query = text;
		livePaging.page = 1;
		endedPaging.page = 1;
	}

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
			{#if listed > 0}
				<div class="tools">
					<input class="search" type="search" placeholder="Search orders: id, image, who, card, phase or why" aria-label="Search the orders" value={query} oninput={(e) => search(e.currentTarget.value)} />
					{#if shownSort.column !== 'changed'}<button type="button" class="btn-secondary small" onclick={sortByChange}>Last changed first</button>{/if}
				</div>
			{/if}
			{#if tab === 'live'}
				{#if liveRows.length === 0}
					<EmptyState title="No live order matches" description="Clear the search to see every live order." />
				{:else}
					<OrderTable orders={liveShown.items} stopIn={accountId} {emails} {me} hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} sort={liveSort} onsort={sortLive} />
					<Pager shown={liveShown} paging={livePaging} label="Pages of live orders" />
				{/if}
			{:else if ended.length === 0}
				<EmptyState title="Nothing has ended yet" />
			{:else if endedRows.length === 0}
				<EmptyState title="No ended order matches" description="Clear the search to see every ended order." />
			{:else}
				<OrderTable orders={endedShown.items} {emails} {me} hrefOf={(o) => accountHref(accountId, `orders/${o.order}`)} sort={endedSort} onsort={sortEnded} />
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

	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-bottom: 10px;
	}

	.tools .small {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.search {
		flex: 1 1 240px;
		max-width: 420px;
		padding: 7px 12px;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		background: var(--color-surface-tint);
		color: var(--color-text-hi);
		font: inherit;
		font-size: 0.82rem;
	}

	.search:focus-visible {
		outline: 2px solid var(--color-success);
		outline-offset: 1px;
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
