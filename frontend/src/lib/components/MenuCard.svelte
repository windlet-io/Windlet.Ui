<script lang="ts">
	import type { Menu } from '#lib/apiTypes.js';
	import { formatBytes, formatPrice } from '#lib/format.js';
	import { binsOf, extraDisk, orderableMenu } from '#lib/menu.js';
	import { menuView } from '#lib/state/menuView.svelte.js';
	import ContentCard from './ContentCard.svelte';
	import EmptyState from './EmptyState.svelte';
	import MenuBins from './MenuBins.svelte';
	import MenuTable from './MenuTable.svelte';
	import MenuViewToggle from './MenuViewToggle.svelte';

	interface Props {
		menu: Menu | null;
		subtitle: string;
		floors?: boolean;
		unavailable?: boolean;
		unavailableText: string;
		emptyTitle: string;
		emptyText?: string;
		anchor?: string;
		onpick?: (size: string) => void;
	}

	let { menu, subtitle, floors = true, unavailable = false, unavailableText, emptyTitle, emptyText, anchor, onpick }: Props = $props();

	const orderable = $derived(orderableMenu(menu));
	const bins = $derived(orderable ? binsOf(orderable.menu) !== null : false);
	const disk = $derived(orderable ? extraDisk(orderable.menu) : null);
</script>

<ContentCard title="Menu" info collapsible {anchor} {subtitle} badge={orderable ? `${orderable.now} now` : undefined} actions={bins ? toggle : undefined}>
	{#if orderable && bins && menuView.current === 'bins'}
		<MenuBins menu={orderable.menu} {onpick} />
	{:else if orderable}
		<MenuTable menu={orderable.menu} {floors} {onpick} />
	{:else if unavailable}
		<EmptyState title="The menu could not be read" description={unavailableText} />
	{:else}
		<EmptyState title={emptyTitle} description={emptyText} />
	{/if}
	{#if orderable && disk}
		<p class="extra-disk muted">More disk than a size includes: up to {formatBytes(disk.most)} an order, at {formatPrice(disk.perGibHour, orderable.menu.currency)} per GiB per hour past the size's own.</p>
	{/if}
</ContentCard>

<style>
	.extra-disk {
		margin: 12px 0 0;
		font-size: 0.875rem;
	}
</style>

{#snippet toggle()}
	<MenuViewToggle />
{/snippet}
