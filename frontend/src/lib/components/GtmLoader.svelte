<script lang="ts">
	import { page } from '$app/state';
	import { GTM_ID, gtmSnippet, isGtmId, primePageView, reportPageView } from '#lib/analytics.js';
	import { consent } from '#lib/consent.svelte.js';

	let injected = false;

	$effect(() => {
		if (consent.status !== 'accepted' || injected || !isGtmId(GTM_ID)) return;
		injected = true;
		const route = { id: page.route.id, params: page.params, url: page.url };
		primePageView(route, document.title);
		const script = document.createElement('script');
		script.textContent = gtmSnippet(GTM_ID);
		document.head.appendChild(script);
		reportPageView(route, document.title, true);
	});
</script>
