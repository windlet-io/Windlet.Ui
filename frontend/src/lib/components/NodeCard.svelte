<script lang="ts">
	import type { Node } from '#lib/apiTypes.js';
	import { formatBytes, formatTime } from '#lib/format.js';
	import { deviceSizes, idleSince, nodeBadge } from '#lib/nodes.js';

	let { node, href }: { node: Node; href: string } = $props();

	const gpu = $derived(node.devices.find((d) => d.compute.some((c) => c.api !== 'cpu')) ?? node.devices[0]);
	const badge = $derived(nodeBadge(node));
	const held = $derived(node.devices.some((d) => d.availability?.state === 'busy'));
	const sizes = $derived(deviceSizes(node));
	const first = $derived(sizes[0]);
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
	{#if first}
		<p class="sells">
			{#if first.sellsAs}Runs as <strong>{first.sellsAs}</strong>{:else}Runs no size{/if}{#if sizes.length > 1}<span class="muted"> (first of {sizes.length} devices)</span>{/if}
		</p>
		{#if first.next && first.stops.length > 0}
			<p class="next muted">Not {first.next}: needs {first.stops.join('; ')}</p>
		{/if}
	{/if}
	<p class="meta muted">{node.devices.length} {node.devices.length === 1 ? 'device' : 'devices'}{#if node.driver} · driver {node.driver}{/if}{#if held} · <span class="chip warning">Held by owner</span>{/if}{#if badge.closed} · <span class="chip neutral">Closed</span>{/if}{#if badge.held} · <span class="chip danger">Held: build too old</span>{:else if badge.draining} · <span class="chip warning">Upgrading</span>{/if}{#if idle} · <span class="chip warning">Idle since {formatTime(idle)}</span>{/if}</p>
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
		font-size: 0.78rem;
	}

	.sells {
		margin: 0;
		font-size: 0.85rem;
	}

	.next {
		margin: 0;
		font-size: 0.78rem;
		overflow-wrap: anywhere;
	}
</style>
