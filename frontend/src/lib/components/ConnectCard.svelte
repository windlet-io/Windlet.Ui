<script lang="ts">
	import { INSTALL_BEST, INSTALL_BEST_WINDOWS, signUpCommand } from '#lib/agentCommands.js';
	import ContentCard from './ContentCard.svelte';
	import CopyLine from './CopyLine.svelte';

	let { bestEndpoint }: { bestEndpoint: string } = $props();

	const signUp = $derived(signUpCommand(bestEndpoint));
</script>

<ContentCard
	title="Connect your agent"
	info
	collapsible
	anchor="connect"
	subtitle="Two lines in a terminal, yours or your agent’s. The second prints a link: open it, sign up or sign in, and approve."
>
	<ol class="steps">
		<li>
			<span class="step">1. Install best</span>
			<CopyLine text={INSTALL_BEST} />
			<span class="muted hint">On Windows, in PowerShell:</span>
			<CopyLine text={INSTALL_BEST_WINDOWS} />
		</li>
		<li>
			<span class="step">2. Sign up</span>
			<CopyLine text={signUp} />
			<span class="muted hint">It prints a link: open it, sign up or sign in, and approve.</span>
		</li>
	</ol>
</ContentCard>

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
