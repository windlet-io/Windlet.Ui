<script lang="ts">
	import { BRAND } from '#lib/config.js';
	import { OG_IMAGE_PATH, OG_IMAGE_SIZE, jsonLdScript } from '#lib/landing.js';

	interface Props {
		title: string;
		description: string;
		siteUrl: string;
		path: string;
		jsonLd?: unknown;
	}

	let { title, description, siteUrl, path, jsonLd }: Props = $props();

	const url = $derived(`${siteUrl}${path === '/' ? '/' : path}`);
	const image = $derived(`${siteUrl}${OG_IMAGE_PATH}`);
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
	<meta property="og:image" content={image} />
	<meta property="og:image:type" content="image/png" />
	<meta property="og:image:width" content={String(OG_IMAGE_SIZE.width)} />
	<meta property="og:image:height" content={String(OG_IMAGE_SIZE.height)} />
	<meta property="og:image:alt" content={title} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />
	{#if jsonLd}
		{@html jsonLdScript(jsonLd)}
	{/if}
</svelte:head>
