<script lang="ts">
	import { page } from '$app/state';
	import { GTM_ID, gtmSnippet, isGtmId, referrerFor, startTags } from '#lib/analytics.js';
	import { consent } from '#lib/consent.svelte.js';

	let injected = false;

	$effect(() => {
		if (consent.status !== 'accepted' || injected || !isGtmId(GTM_ID)) return;
		injected = true;
		startTags({ id: page.route.id, status: page.status, params: page.params, url: page.url }, document.title, referrerFor(document.referrer), () => {
			const script = document.createElement('script');
			script.textContent = gtmSnippet(GTM_ID);
			document.head.appendChild(script);
		});
	});
</script>
