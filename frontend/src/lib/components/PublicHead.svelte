<script lang="ts">
	import { BRAND } from '#lib/config.js';

	interface Props {
		title: string;
		description: string;
		siteUrl: string;
		path: string;
	}

	let { title, description, siteUrl, path }: Props = $props();

	const url = $derived(`${siteUrl}${path === '/' ? '/' : path}`);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={url} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content={BRAND} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={url} />
	<meta property="og:image" content={`${siteUrl}/assets/logo.svg`} />
	<meta name="twitter:card" content="summary" />
</svelte:head>
