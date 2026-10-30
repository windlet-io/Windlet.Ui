<script lang="ts">
	import { onMount } from 'svelte';
	import { initMenuView, MENU_VIEWS, menuView, setMenuView } from '#lib/state/menuView.svelte.js';
	import ViewToggle from './ViewToggle.svelte';

	onMount(initMenuView);
</script>

<ViewToggle
	views={[
		{ id: 'bins', label: 'Bins', icon: 'bars' },
		{ id: 'table', label: 'Table', icon: 'rows' }
	]}
	active={menuView.current}
	label="Show the menu as"
	onselect={(id) => setMenuView(MENU_VIEWS.find((v) => v === id) ?? 'bins')}
/>
