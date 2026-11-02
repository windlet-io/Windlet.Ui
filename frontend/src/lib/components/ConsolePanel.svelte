<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { runTurn, stopTurn } from '#lib/console/turn.js';
	import { consoleView, type Dock } from '#lib/state/console.svelte.js';
	import ConsoleText from './ConsoleText.svelte';

	const DOCKS: { at: Dock; label: string }[] = [
		{ at: 'left', label: 'Dock on the left' },
		{ at: 'bottom', label: 'Dock at the bottom' },
		{ at: 'right', label: 'Dock on the right' }
	];

	let { accountId }: { accountId: string } = $props();

	let draft = $state('');
	let scroller = $state<HTMLDivElement>();
	let input = $state<HTMLTextAreaElement>();
	let panel = $state<HTMLElement>();
	let wide = $state(false);
	let dragging = $state(false);
	let greeted = $state(false);

	const mine = $derived(consoleView.talk.accountId === accountId);
	const items = $derived(mine ? consoleView.talk.items : []);
	const approval = $derived(mine ? consoleView.talk.approval : null);
	const dock = $derived(consoleView.placement.dock);
	const size = $derived(dock === 'bottom' ? consoleView.placement.bottom : consoleView.placement.side);
	const maximized = $derived(consoleView.placement.maximized);
	const working = $derived(consoleView.busy && !consoleView.live.some((s) => s.kind === 'reply' || (s.kind === 'step' && s.state === 'running')));

	$effect(() => {
		const at = wide && !maximized ? dock : null;
		const style = document.documentElement.style;
		style.setProperty('--console-bottom', at === 'bottom' ? `${size}px` : '0px');
		style.setProperty('--console-left', at === 'left' ? `${size}px` : '0px');
		style.setProperty('--console-right', at === 'right' ? `${size}px` : '0px');
	});

	$effect(() => {
		if (greeted || consoleView.busy || items.length > 0 || consoleView.live.length > 0) return;
		greeted = true;
		untrack(() => void runTurn(accountId));
	});

	$effect(() => {
		void [items.length, consoleView.live, consoleView.error, approval];
		if (!scroller) return;
		const near = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 96;
		void tick().then(() => {
			if (near && scroller) scroller.scrollTop = scroller.scrollHeight;
		});
	});

	onMount(() => {
		const media = window.matchMedia('(min-width: 768px)');
		const set = () => (wide = media.matches);
		set();
		media.addEventListener('change', set);
		input?.focus();
		return () => {
			media.removeEventListener('change', set);
			for (const side of ['bottom', 'left', 'right']) document.documentElement.style.removeProperty(`--console-${side}`);
		};
	});

	async function send() {
		const say = draft.trim();
		if (!say || consoleView.busy) return;
		draft = '';
		await runTurn(accountId, { say });
		input?.focus();
	}

	function decide(allow: boolean) {
		if (approval) void runTurn(accountId, { decision: { id: approval.id, allow } });
	}

	function fresh() {
		stopTurn();
		consoleView.error = '';
		consoleView.live = [];
		consoleView.talk = { accountId, items: [], approval: null };
		greeted = false;
	}

	function retry() {
		consoleView.error = '';
		if (items.length === 0) void runTurn(accountId);
	}

	function keys(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
			e.preventDefault();
			void send();
		}
	}

	const place = (change: Partial<typeof consoleView.placement>) => (consoleView.placement = { ...consoleView.placement, ...change });
	const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), Math.round(v)));

	function resize(e: PointerEvent) {
		if (!dragging || !panel) return;
		if (dock === 'bottom') place({ bottom: clamp(panel.getBoundingClientRect().bottom - e.clientY, 180, window.innerHeight - 200) });
		else place({ side: clamp(dock === 'left' ? e.clientX : window.innerWidth - e.clientX, 320, window.innerWidth - 380) });
	}
</script>

<aside
	class="console"
	class:wide
	class:maximized
	class:bottom={dock === 'bottom'}
	class:left={dock === 'left'}
	class:right={dock === 'right'}
	class:dragging
	style={`--console-size: ${size}px`}
	aria-label="Console"
	bind:this={panel}
>
	{#if wide && !maximized}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<div
			class="grip"
			role="separator"
			aria-orientation={dock === 'bottom' ? 'horizontal' : 'vertical'}
			aria-label="Resize the Console"
			onpointerdown={(e) => {
				dragging = true;
				(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
			}}
			onpointermove={resize}
			onpointerup={() => (dragging = false)}
			onpointercancel={() => (dragging = false)}
		></div>
	{:else if !wide}
		<div class="handle" aria-hidden="true"></div>
	{/if}

	<header class="bar">
		<span class="title"><span class="prompt" aria-hidden="true">&gt;_</span> Console</span>
		<div class="actions">
			{#if wide}
				<div class="docks" role="group" aria-label="Where the Console sits">
					{#each DOCKS as d (d.at)}
						<button type="button" class="icon-btn" class:active={dock === d.at && !maximized} aria-pressed={dock === d.at} title={d.label} aria-label={d.label} onclick={() => place({ dock: d.at, maximized: false })}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<rect x="3.5" y="4.5" width="17" height="15" fill="none" stroke="currentColor" stroke-width="1.5" />
								{#if d.at === 'left'}<rect x="3.5" y="4.5" width="6.5" height="15" fill="currentColor" />{:else if d.at === 'right'}<rect x="14" y="4.5" width="6.5" height="15" fill="currentColor" />{:else}<rect x="3.5" y="13.5" width="17" height="6" fill="currentColor" />{/if}
							</svg>
						</button>
					{/each}
				</div>
				<button type="button" class="icon-btn" class:active={maximized} title={maximized ? 'Restore' : 'Maximise'} aria-label={maximized ? 'Restore the Console' : 'Maximise the Console'} onclick={() => place({ maximized: !maximized })}>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						{#if maximized}<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" stroke-width="1.5" />{:else}<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="1.5" />{/if}
					</svg>
				</button>
			{/if}
			<button type="button" class="icon-btn" title="New conversation" aria-label="New conversation" onclick={fresh}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
			</button>
			<button type="button" class="icon-btn" title="Close" aria-label="Close the Console" onclick={() => (consoleView.open = false)}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
			</button>
		</div>
	</header>

	<div class="talk" bind:this={scroller} aria-live="polite">
		<p class="disclosure">Optional, and runs on OpenAI: what you write and what it reads for you go there, not to train models, and are kept up to 30 days for abuse checks. <a href="/privacy">Privacy Notice</a></p>
		{#each items as item, i (item.id ?? `${item.kind}-${i}`)}
			{#if item.kind === 'said'}
				<div class="said"><p>{item.text}</p></div>
			{:else if item.kind === 'reply'}
				<div class="reply"><ConsoleText text={item.text ?? ''} /></div>
			{:else}
				<div class="step" class:failed={item.ok === false} class:waiting={item.answer == null}><span class="dot" aria-hidden="true"></span><span>{item.label}</span></div>
			{/if}
		{/each}
		{#each consoleView.live as segment, i (i)}
			{#if segment.kind === 'said'}
				<div class="said"><p>{segment.text}</p></div>
			{:else if segment.kind === 'reply'}
				<div class="reply"><ConsoleText text={segment.text} /></div>
			{:else}
				<div class="step" class:running={segment.state === 'running'} class:failed={segment.state === 'failed'}><span class="dot" aria-hidden="true"></span><span>{segment.label}</span></div>
			{/if}
		{/each}
		{#if approval}
			<div class="approval" role="group" aria-label="The Console asks before it goes on">
				<p class="warning">{approval.warning}</p>
				<p class="what">It will send <code>{approval.schema}</code>.</p>
				<div class="choices">
					<button type="button" class="btn-primary" disabled={consoleView.busy} onclick={() => decide(true)}>Allow</button>
					<button type="button" class="btn-secondary" disabled={consoleView.busy} onclick={() => decide(false)}>Don't</button>
				</div>
			</div>
		{/if}
		{#if working}
			<p class="working">Working<span class="cursor" aria-hidden="true">_</span></p>
		{/if}
		{#if consoleView.error}
			<div class="error" role="alert">
				<p>{consoleView.error}</p>
				{#if items.length === 0}<button type="button" class="btn-secondary" onclick={retry}>Try again</button>{/if}
			</div>
		{/if}
	</div>

	<form
		class="composer"
		onsubmit={(e) => {
			e.preventDefault();
			void send();
		}}
	>
		<textarea rows="2" bind:this={input} bind:value={draft} onkeydown={keys} placeholder={approval ? 'Or say something else instead' : 'Ask about a size, run a workload, read your bill…'} aria-label="Message to the Console"></textarea>
		{#if consoleView.busy}
			<button type="button" class="btn-secondary" onclick={stopTurn}>Stop</button>
		{:else}
			<button type="submit" class="btn-primary" disabled={!draft.trim()}>Send</button>
		{/if}
	</form>
</aside>

<style>
	.console {
		box-sizing: border-box;
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		height: min(80dvh, 560px);
		z-index: 990;
		display: flex;
		flex-direction: column;
		background: var(--color-modal-bg);
		color: var(--color-text-primary);
		border-top: 1px solid var(--color-modal-border);
		border-radius: 12px 12px 0 0;
		box-shadow: 0 -8px 24px rgba(0, 0, 0, 0.18);
		padding-bottom: calc(env(safe-area-inset-bottom, 0px) + var(--beta-bar-height, 0px));
	}

	.disclosure {
		margin: 0;
		font-size: 0.75rem;
		color: var(--color-text-lo);
	}

	.handle {
		width: 40px;
		height: 4px;
		margin: 6px auto 0;
		border-radius: 2px;
		background: var(--color-border);
		flex: none;
	}

	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 8px 6px 12px;
		border-bottom: 1px solid var(--color-border-light);
		flex: none;
	}

	.title {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-family: var(--font-mono);
		font-weight: 600;
		font-size: 0.9rem;
		white-space: nowrap;
	}

	.prompt {
		color: var(--color-accent);
	}

	.actions,
	.docks {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	.docks {
		margin-right: 6px;
		padding-right: 6px;
		border-right: 1px solid var(--color-border-light);
	}

	.icon-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		padding: 0;
		border: none;
		border-radius: var(--radius-btn);
		background: transparent;
		color: var(--color-text-med);
		cursor: pointer;
	}

	.icon-btn:hover {
		background: var(--color-surface-subtle);
		color: var(--color-text-primary);
	}

	.icon-btn svg {
		width: 18px;
		height: 18px;
	}

	.icon-btn.active {
		color: var(--color-accent);
	}

	.talk {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: 12px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		font-size: 0.9rem;
	}

	.said {
		align-self: flex-end;
		max-width: 85%;
		padding: 8px 12px;
		background: var(--color-surface-tint);
		border: 1px solid var(--color-border-light);
		border-radius: 12px;
	}

	.said p {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.reply {
		line-height: 1.5;
		overflow-wrap: anywhere;
	}

	.step {
		display: flex;
		align-items: center;
		gap: 8px;
		font-family: var(--font-mono);
		font-size: 0.78rem;
		color: var(--color-text-muted);
	}

	.step .dot {
		width: 7px;
		height: 7px;
		flex: none;
		border-radius: 50%;
		background: var(--color-success);
	}

	.step.running .dot {
		background: var(--color-warning);
		animation: blink 1s steps(1, end) infinite;
	}

	.step.waiting .dot {
		background: var(--color-warning);
	}

	.step.failed .dot {
		background: var(--color-danger);
	}

	.approval {
		display: grid;
		gap: 8px;
		padding: 10px 12px;
		border: 1px solid var(--color-warning);
		border-radius: 12px;
		background: var(--color-surface-subtle);
	}

	.approval p {
		margin: 0;
	}

	.approval .what {
		font-size: 0.85rem;
		color: var(--color-text-muted);
	}

	.approval code {
		font-family: var(--font-mono);
	}

	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.working {
		margin: 0;
		font-family: var(--font-mono);
		font-size: 0.85rem;
		color: var(--color-text-muted);
	}

	.cursor {
		animation: blink 1s steps(1, end) infinite;
	}

	.error {
		display: grid;
		gap: 8px;
		justify-items: start;
	}

	.error p {
		margin: 0;
		color: var(--color-danger);
	}

	.composer {
		display: flex;
		align-items: flex-end;
		gap: 8px;
		padding: 10px 12px;
		border-top: 1px solid var(--color-border-light);
		flex: none;
	}

	.composer textarea {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		max-height: 160px;
		resize: none;
		box-sizing: border-box;
		padding: 8px 10px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
		font: inherit;
		font-size: 16px;
	}

	@keyframes blink {
		50% {
			opacity: 0;
		}
	}

	@media (min-width: 768px) {
		.composer textarea {
			font-size: 0.9rem;
		}

		.console.wide {
			border-radius: 0;
			box-shadow: none;
			padding-bottom: 0;
			bottom: var(--beta-bar-height, 0px);
		}

		.console.wide.bottom {
			height: var(--console-size);
			border-top: 1px solid var(--color-modal-border);
		}

		.console.wide.left,
		.console.wide.right {
			top: 0;
			height: auto;
			width: var(--console-size);
			border-top: none;
		}

		.console.wide.left {
			right: auto;
			border-right: 1px solid var(--color-modal-border);
		}

		.console.wide.right {
			left: auto;
			border-left: 1px solid var(--color-modal-border);
		}

		.console.wide.maximized {
			top: 0;
			left: 0;
			right: 0;
			width: auto;
			height: auto;
		}

		.grip {
			position: absolute;
			z-index: 1;
			touch-action: none;
		}

		.bottom .grip {
			left: 0;
			right: 0;
			top: -4px;
			height: 8px;
			cursor: ns-resize;
		}

		.left .grip {
			top: 0;
			bottom: 0;
			right: -4px;
			width: 8px;
			cursor: ew-resize;
		}

		.right .grip {
			top: 0;
			bottom: 0;
			left: -4px;
			width: 8px;
			cursor: ew-resize;
		}

		.grip:hover,
		.dragging .grip {
			background: var(--color-accent);
		}

		.dragging {
			user-select: none;
		}
	}
</style>
