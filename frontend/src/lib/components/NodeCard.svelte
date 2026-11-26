<script lang="ts">
	import type { Node } from '#lib/apiTypes.js';
	import { formatBytes, formatTime } from '#lib/format.js';
	import { idleSince, nodeBadge } from '#lib/nodes.js';

	let { node, href }: { node: Node; href: string } = $props();

	const gpu = $derived(node.devices.find((d) => d.compute.some((c) => c.api !== 'cpu')) ?? node.devices[0]);
	const badge = $derived(nodeBadge(node));
	const held = $derived(node.devices.some((d) => d.availability?.state === 'busy'));
	const idle = $derived(idleSince(node));
</script>

<article class="node panel">
	<header class="head">
		<a class="name mono" {href}>{node.name}</a>
		<span class="status-line {badge.tone}"><span class="status-dot {badge.tone}" class:live={badge.live}></span>{badge.label}</span>
	</header>
	{#if gpu}
		<p class="spec">{gpu.name} · {formatBytes(gpu.memory.total_bytes)}</p>
	{/if}
	{#if node.devices.length > 1 || held || badge.closed || badge.held || badge.draining || idle}
		<p class="meta">
			{#if node.devices.length > 1}<span class="muted">{node.devices.length} devices</span>{/if}
			{#if held}<span class="chip warning">Held by owner</span>{/if}
			{#if badge.closed}<span class="chip neutral">Closed</span>{/if}
			{#if badge.held}<span class="chip danger">Held: build too old</span>{:else if badge.draining}<span class="chip warning">Upgrading</span>{/if}
			{#if idle}<span class="chip warning">Idle since {formatTime(idle)}</span>{/if}
		</p>
	{/if}
</article>

<style>
	.node {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.name {
		font-weight: 600;
		font-size: 0.95rem;
		overflow-wrap: anywhere;
	}

	.spec {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-text-hi);
	}

	.meta {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		font-size: 0.78rem;
	}
</style>
