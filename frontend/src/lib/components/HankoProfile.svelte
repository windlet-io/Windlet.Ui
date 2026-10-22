<script lang="ts">
	import './hanko-style.css';
	import { onMount } from 'svelte';
	import { register } from '@teamhanko/hanko-elements';
	import { HANKO_API_URL } from '#lib/config.js';

	let configured = $state(true);

	onMount(() => {
		if (!HANKO_API_URL) {
			configured = false;
			return;
		}
		register(HANKO_API_URL).catch((err) => {
			console.error('Failed to initialise Hanko elements:', err);
			configured = false;
		});
	});
</script>

{#if configured}
	<hanko-profile></hanko-profile>
{:else}
	<p class="muted">Passkeys and email addresses are managed here once Windlet's Hanko project exists.</p>
{/if}
