<script lang="ts">
	import type { Menu } from '#lib/apiTypes.js';
	import { binsOf, orderableMenu } from '#lib/menu.js';
	import { menuView } from '#lib/state/menuView.svelte.js';
	import ContentCard from './ContentCard.svelte';
	import EmptyState from './EmptyState.svelte';
	import MenuBins from './MenuBins.svelte';
	import MenuTable from './MenuTable.svelte';
	import MenuViewToggle from './MenuViewToggle.svelte';

	interface Props {
		menu: Menu | null;
		subtitle: string;
		/** The table's floors and offered columns: the public page shows them, an account's page reads the bins. */
		floors?: boolean;
		unavailable?: boolean;
		unavailableText: string;
		emptyTitle: string;
		emptyText?: string;
		anchor?: string;
	}

	let { menu, subtitle, floors = true, unavailable = false, unavailableText, emptyTitle, emptyText, anchor }: Props = $props();

	const orderable = $derived(orderableMenu(menu));
	const bins = $derived(orderable ? binsOf(orderable.menu) !== null : false);
</script>

<ContentCard title="Menu" info collapsible {anchor} {subtitle} badge={orderable ? `${orderable.now} now` : undefined} actions={bins ? toggle : undefined}>
	{#if orderable && bins && menuView.current === 'bins'}
		<MenuBins menu={orderable.menu} />
	{:else if orderable}
		<MenuTable menu={orderable.menu} {floors} />
	{:else if unavailable}
		<EmptyState title="The menu could not be read" description={unavailableText} />
	{:else}
		<EmptyState title={emptyTitle} description={emptyText} />
	{/if}
</ContentCard>

{#snippet toggle()}
	<MenuViewToggle />
{/snippet}
