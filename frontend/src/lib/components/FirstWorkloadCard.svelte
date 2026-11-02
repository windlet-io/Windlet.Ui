<script lang="ts">
	import { firstWorkloadPrompt, INSTALL_BEST, INSTALL_BEST_WINDOWS, RUN_A_WORKLOAD_RECIPE, signUpCommand } from '#lib/agentCommands.js';
	import ContentCard from './ContentCard.svelte';
	import CopyLine from './CopyLine.svelte';
	import ViewToggle from './ViewToggle.svelte';

	let { bestEndpoint }: { bestEndpoint: string } = $props();

	let view = $state('assistant');
	const prompt = $derived(firstWorkloadPrompt(bestEndpoint));
	const signIn = $derived(signUpCommand(bestEndpoint));
</script>

<ContentCard title="Run your first workload" subtitle="An AI assistant or a terminal places the order. It then shows on this page, with its logs and cost." actions={toggle}>
	{#if view === 'assistant'}
		<ol class="steps">
			<li>
				<span class="step">1. Say this to your AI assistant</span>
				<CopyLine text={prompt} block wrap />
				<span class="muted hint">It needs to make web requests or run MCP tools, as Claude, ChatGPT, Copilot and Cursor can.</span>
			</li>
			<li>
				<span class="step">2. Approve it</span>
				<span class="muted hint">It gives you a link and a short code. Open the link and approve once.</span>
			</li>
			<li>
				<span class="step">3. Confirm the price</span>
				<span class="muted hint">It tells you the price before ordering. A test like this runs for seconds and costs less than a cent.</span>
			</li>
		</ol>
	{:else}
		<ol class="steps">
			<li>
				<span class="step">1. Install best</span>
				<CopyLine text={INSTALL_BEST} />
				<span class="muted hint">On Windows, in PowerShell:</span>
				<CopyLine text={INSTALL_BEST_WINDOWS} />
			</li>
			<li>
				<span class="step">2. Sign in</span>
				<CopyLine text={signIn} />
				<span class="muted hint">It prints a link. Open it and approve.</span>
			</li>
			<li>
				<span class="step">3. Read the steps to order</span>
				<CopyLine text={RUN_A_WORKLOAD_RECIPE} />
			</li>
		</ol>
	{/if}
</ContentCard>

{#snippet toggle()}
	<ViewToggle
		views={[
			{ id: 'assistant', label: 'AI assistant' },
			{ id: 'terminal', label: 'Terminal' }
		]}
		bind:active={view}
		label="Order with"
		remember="first-workload-view"
	/>
{/snippet}

<style>
	.steps {
		display: grid;
		gap: 16px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		gap: 6px;
		min-width: 0;
	}

	.step {
		font-family: var(--font-mono);
		font-size: 0.7rem;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--color-text-lo);
	}

	.hint {
		font-size: 0.78rem;
	}
</style>
