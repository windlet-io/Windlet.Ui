<script lang="ts">
	import { GTM_ID, gtmSnippet, isGtmId } from '#lib/analytics.js';
	import { consent } from '#lib/consent.svelte.js';

	let injected = false;

	$effect(() => {
		if (consent.status !== 'accepted' || injected || !isGtmId(GTM_ID)) return;
		injected = true;
		const script = document.createElement('script');
		script.textContent = gtmSnippet(GTM_ID);
		document.head.appendChild(script);
	});
</script>
