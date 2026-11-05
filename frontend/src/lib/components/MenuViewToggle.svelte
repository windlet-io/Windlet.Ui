<script lang="ts">
	import { onMount } from 'svelte';
	import { initMenuView, MENU_VIEWS, setMenuView, type MenuView } from '#lib/state/menuView.svelte.js';
	import ViewToggle from './ViewToggle.svelte';

	let { views, shown }: { views: MenuView[]; shown: MenuView } = $props();

	const LABELS: Record<MenuView, { label: string; icon: 'groups' | 'bars' | 'rows' }> = {
		catalogue: { label: 'Catalogue', icon: 'groups' },
		bins: { label: 'Bins', icon: 'bars' },
		table: { label: 'Table', icon: 'rows' }
	};

	onMount(initMenuView);
</script>

<ViewToggle
	views={views.map((id) => ({ id, ...LABELS[id] }))}
	active={shown}
	label="Show the menu as"
	onselect={(id) => setMenuView(MENU_VIEWS.find((v) => v === id) ?? 'catalogue')}
/>
