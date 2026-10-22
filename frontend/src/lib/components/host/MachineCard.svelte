<script lang="ts">
	import type { Machine } from '#lib/apiTypes.js';
	import { formatBytes } from '#lib/format.js';
	import CopyLine from '../CopyLine.svelte';
	import { approveLine } from '#lib/hostLive.js';

	let { machine, href }: { machine: Machine; href: string } = $props();

	const gpu = $derived(machine.devices.find((d) => d.compute.some((c) => c.api !== 'cpu')) ?? machine.devices[0]);
	const tone = $derived(machine.state === 'up' ? 'success' : machine.state === 'joining' ? 'warning' : 'danger');
	const label = $derived(machine.state === 'up' ? 'Up' : machine.state === 'joining' ? 'Pending' : 'Unreachable');
	const held = $derived(machine.devices.some((d) => d.availability?.state === 'busy'));
</script>

<article class="machine panel">
	<header class="head">
		<a class="name mono" {href}>{machine.peer}</a>
		<span class="status-line {tone}"><span class="status-dot {tone}" class:live={machine.state === 'up'}></span>{label}</span>
	</header>
	{#if gpu}
		<p class="spec">{gpu.name} · {formatBytes(gpu.memory.total_bytes)}</p>
	{/if}
	<p class="meta muted">Cloud <span class="mono">{machine.cloud}</span>{#if machine.driver} · driver {machine.driver}{/if}{#if held} · <span class="chip warning">Held by owner</span>{/if}</p>
	{#if machine.state === 'joining' && machine.approve_code}
		<div class="callout-warning pending">
			<div class="callout-header">Waiting for you to approve Windlet's cloud on this machine</div>
			<p class="hint">Run this on the machine itself, within ten minutes of your agent registering it:</p>
			<CopyLine text={approveLine(machine.approve_code)} />
		</div>
	{/if}
</article>

<style>
	.machine {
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

	.pending {
		margin-top: 6px;
	}

	.hint {
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-text-med);
	}
</style>
