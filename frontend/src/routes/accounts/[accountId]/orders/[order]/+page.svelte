<script lang="ts">
	import { page } from '$app/state';
	import OrderPage from '#lib/components/OrderPage.svelte';
</script>

{#key page.params.order}
	<OrderPage />
{/key}
