<script lang="ts">
	import { INSTALL_BEST, INSTALL_BEST_WINDOWS, signUpCommand, signUpPrompt } from '#lib/agentCommands.js';
	import ContentCard from './ContentCard.svelte';
	import CopyLine from './CopyLine.svelte';
	import ViewToggle from './ViewToggle.svelte';

	let { bestEndpoint }: { bestEndpoint: string } = $props();

	let view = $state('cli');
	const signUp = $derived(signUpCommand(bestEndpoint));
	const prompt = $derived(signUpPrompt(bestEndpoint));
</script>

<ContentCard
	title="Connect your agent"
	info
	collapsible
	anchor="connect"
	subtitle={view === 'cli'
		? 'Two lines in a terminal, yours or your agent’s: best, the command line every BEST service answers.'
		: 'One line to your AI assistant: Claude, ChatGPT, Copilot, Cursor, any that makes web requests or runs MCP tools.'}
	actions={toggle}
>
	{#if view === 'cli'}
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
	{:else}
		<ol class="steps">
			<li>
				<span class="step">Say this to your AI assistant</span>
				<CopyLine text={prompt} />
				<span class="muted hint">
					It gives you a link and a short code: open it, sign up or sign in, and approve it once. It keeps the key it is given, never in the
					conversation.
				</span>
			</li>
		</ol>
	{/if}
</ContentCard>

{#snippet toggle()}
	<ViewToggle
		views={[
			{ id: 'cli', label: 'CLI' },
			{ id: 'mcp', label: 'MCP' }
		]}
		bind:active={view}
		label="Connect with"
		remember="connect-view"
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
