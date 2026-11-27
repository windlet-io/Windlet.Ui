<script lang="ts">
	import type { Menu } from '#lib/apiTypes.js';
	import type { OrderPick } from '#lib/catalogue.js';
	import { formatBytes, formatPrice } from '#lib/format.js';
	import { binsOf, extraDisk, menuBody, orderableMenu } from '#lib/menu.js';
	import { menuTitle } from '#lib/orderRows.js';
	import { menuView, shownView, viewsOf } from '#lib/state/menuView.svelte.js';
	import ContentCard from './ContentCard.svelte';
	import EmptyState from './EmptyState.svelte';
	import MenuBins from './MenuBins.svelte';
	import MenuCatalogue from './MenuCatalogue.svelte';
	import MenuTable from './MenuTable.svelte';
	import MenuViewToggle from './MenuViewToggle.svelte';
	import OwnCards from './OwnCards.svelte';

	interface Props {
		menu: Menu | null;
		floors?: boolean;
		unavailable?: boolean;
		unavailableText: string;
		emptyTitle: string;
		emptyText?: string;
		anchor?: string;
		onpick?: (pick: OrderPick) => void;
		machinesOf?: (model: string) => string[];
		nodeHref?: (node: string) => string;
	}

	let { menu, floors = true, unavailable = false, unavailableText, emptyTitle, emptyText, anchor, onpick, machinesOf, nodeHref }: Props = $props();

	const CATALOGUE =
		'Each row is a GPU model, pooled across hosts: you are never told whose machine runs your job. Its price is per hour, billed by the second while a workload runs; hover a price for the second. Rows sit under the tightest size filter they meet: ordering a filter takes whichever card it accepts is free first, at that card\'s price. Free now / on offer: signed in, how many of its cards could start an order at once; otherwise Now, it can start at once, Queue, it waits for room, or Not offered.';
	const SIZES =
		'Each size shows its device memory and its price per hour. You pay per second while a workload runs. Now: it can start at once. Queue: it waits for room, and says why when a booking is not the whole of it. Not offered: no device can take this size at the moment.';

	const OWN = "The cards on your own machines. An order of one runs only on them, at no price. Free now: how many of its cards could start an order at once.";

	const orderable = $derived(orderableMenu(menu));
	const own = $derived(orderable?.menu.own_models ?? []);
	const body = $derived(menuBody(orderable?.menu ?? null, own.length, unavailable));
	const priced = $derived(body === 'priced');
	const has = $derived({ catalogue: !!orderable?.menu.offers?.length, bins: orderable ? binsOf(orderable.menu) !== null : false });
	const views = $derived(viewsOf(has));
	const shown = $derived(shownView(menuView.current, has));
	const disk = $derived(orderable && priced ? extraDisk(orderable.menu) : null);
	const subtitle = $derived(priced ? `${own.length > 0 ? `${OWN} ` : ''}${shown === 'catalogue' ? CATALOGUE : SIZES}` : OWN);
	const badge = $derived(orderable && priced ? `${orderable.ownNow + (shown === 'catalogue' ? orderable.offersNow : orderable.now)} now` : undefined);
	const sizePick = $derived(onpick ? (size: string) => onpick({ kind: 'size', id: size }) : undefined);
</script>

<ContentCard
	title={menuTitle(body)}
	info
	collapsible
	{anchor}
	{subtitle}
	{badge}
	actions={priced && views.length > 1 ? toggle : undefined}
>
	{#if own.length > 0}
		<OwnCards models={own} {onpick} {machinesOf} {nodeHref} />
	{/if}
	{#if orderable && priced}
		<div class:after-own={own.length > 0}>
			{#if shown === 'catalogue'}
				<MenuCatalogue menu={orderable.menu} {onpick} />
			{:else if shown === 'bins'}
				<MenuBins menu={orderable.menu} onpick={sizePick} />
			{:else if orderable.menu.sizes.length > 0}
				<MenuTable menu={orderable.menu} {floors} onpick={sizePick} />
			{:else}
				<EmptyState title="No size is on the menu" description="Order from the catalogue instead." />
			{/if}
		</div>
	{:else if body === 'unavailable'}
		<EmptyState title="The menu could not be read" description={unavailableText} />
	{:else if body === 'empty'}
		<EmptyState title={emptyTitle} description={emptyText} />
	{/if}
	{#if orderable && disk}
		<p class="extra-disk muted">More disk than an order includes: up to {formatBytes(disk.most)} an order, at {formatPrice(disk.perGibHour, orderable.menu.currency)} per GiB per hour past its own.</p>
	{/if}
</ContentCard>

<style>
	.extra-disk {
		margin: 12px 0 0;
		font-size: 0.875rem;
	}

	.after-own {
		margin-top: 16px;
	}
</style>

{#snippet toggle()}
	<MenuViewToggle {views} {shown} />
{/snippet}
