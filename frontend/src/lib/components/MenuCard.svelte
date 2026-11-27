<script lang="ts">
	import type { Menu } from '#lib/apiTypes.js';
	import type { OrderPick } from '#lib/catalogue.js';
	import { menuBody, orderableMenu } from '#lib/menu.js';
	import ContentCard from './ContentCard.svelte';
	import EmptyState from './EmptyState.svelte';
	import OwnCards from './OwnCards.svelte';

	interface Props {
		menu: Menu | null;
		unavailable?: boolean;
		unavailableText: string;
		emptyTitle: string;
		emptyText?: string;
		anchor?: string;
		onpick?: (pick: OrderPick) => void;
		machinesOf?: (model: string) => string[];
		nodeHref?: (node: string) => string;
	}

	let { menu, unavailable = false, unavailableText, emptyTitle, emptyText, anchor, onpick, machinesOf, nodeHref }: Props = $props();

	const OWN = 'The cards on your own machines. An order of one runs only on them, at no price. Free now: how many of its cards could start an order at once.';

	const orderable = $derived(orderableMenu(menu));
	const own = $derived(orderable?.own ?? []);
	const body = $derived(menuBody(menu, own.length, unavailable));
</script>

<ContentCard title="Your cards" info collapsible {anchor} subtitle={OWN}>
	{#if own.length > 0}
		<OwnCards models={own} {onpick} {machinesOf} {nodeHref} />
	{:else if body === 'unavailable'}
		<EmptyState title="Your cards could not be read" description={unavailableText} />
	{:else}
		<EmptyState title={emptyTitle} description={emptyText} />
	{/if}
</ContentCard>
