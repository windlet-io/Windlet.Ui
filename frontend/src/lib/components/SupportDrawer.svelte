<script lang="ts">
	import { tick, untrack } from 'svelte';
	import toast from 'svelte-5-french-toast';
	import { page } from '$app/state';
	import type { CommandAccepted, SupportMessage, SupportThread } from '#lib/apiTypes.js';
	import { APP_VERSION, BRAND } from '#lib/config.js';
	import { fetchOwn, postOwn } from '#lib/fetchOwn.js';
	import { accountHref } from '#lib/navItems.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import { connectivity } from '#lib/state/connectivity.svelte.js';
	import { connectLive, live } from '#lib/state/live.svelte.js';
	import { session } from '#lib/state/session.svelte.js';
	import { closeSupport, forgetThread, holdThread, markRead, support } from '#lib/state/support.svelte.js';
	import { theme } from '#lib/state/theme.svelte.js';
	import { browserOf, contextOf, currentTrail, draftAfterRefusal, idForWords, SUPPORT_MESSAGE_MAX, withPending } from '#lib/support.js';

	let draft = $state('');
	let sending = $state<string | null>(null);
	let pending = $state.raw<SupportMessage[]>([]);
	let refused: { id: string; text: string } | null = null;
	let list = $state<HTMLDivElement>();
	let composer = $state<HTMLTextAreaElement>();

	const accountId = $derived(session.state === 'authenticated' ? (session.user?.accountId ?? null) : null);
	const signedOut = $derived(session.state !== 'authenticated' && session.state !== 'pending');
	const shown = $derived(withPending(support.messages, pending));
	const remaining = $derived(SUPPORT_MESSAGE_MAX - draft.length);
	const canSend = $derived(draft.trim().length > 0 && remaining >= 0 && sending === null && accountId !== null);

	$effect(() => {
		const id = accountId;
		if (id) untrack(() => connectLive(id));
	});

	$effect(() => {
		const id = accountId;
		void live.opened;
		void live.support;
		if (!id) {
			untrack(forgetThread);
			return;
		}
		let current = true;
		fetchOwn<SupportThread>(accountHref(id, 'support')).then(
			(thread) => {
				if (!current) return;
				holdThread(id, thread);
				pending = pending.filter((p) => !thread.messages.some((m) => m.id.toLowerCase() === p.id.toLowerCase()));
			},
			() => {
				if (current) support.unavailable = true;
			}
		);
		return () => {
			current = false;
		};
	});

	$effect(() => {
		if (support.open && accountId && support.lastMessageAt) markRead(accountId, support.lastMessageAt);
	});

	$effect(() => {
		void shown.length;
		if (support.open && list) list.scrollTop = list.scrollHeight;
	});

	$effect(() => {
		if (support.open) void tick().then(() => composer?.focus());
	});

	function contextNow(): Record<string, string> {
		const { accountId: _account, ...shownIds } = page.params;
		return contextOf({
			route: page.route.id,
			pageTitle: document.title,
			...shownIds,
			appVersion: APP_VERSION,
			theme: theme.current,
			viewport: `${window.innerWidth}x${window.innerHeight}`,
			browser: browserOf(navigator.userAgent),
			live: connectivity.degraded ? 'degraded' : 'connected',
			online: navigator.onLine ? undefined : 'offline',
			language: navigator.language,
			timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
		});
	}

	async function send(): Promise<void> {
		if (!canSend || !accountId) return;
		const text = draft.trim();
		const id = idForWords(refused, text, () => crypto.randomUUID());
		sending = id;
		pending = [...pending, { id, author: 'user', message: text, page: null, at: new Date().toISOString() }];
		draft = '';
		try {
			await postOwn<CommandAccepted>(accountHref(accountId, 'support'), { action: 'submit-feedback', feedbackId: id, message: text, page: page.url.pathname, context: contextNow(), trail: currentTrail() });
			refused = null;
		} catch (err) {
			pending = pending.filter((m) => m.id !== id);
			draft = draftAfterRefusal(text, draft);
			refused = { id, text };
			toast.error(err instanceof Error ? err.message : 'That did not send. Try again.');
		} finally {
			sending = null;
		}
	}

	function onComposerKey(e: KeyboardEvent): void {
		if (e.key !== 'Enter' || e.shiftKey || window.matchMedia('(pointer: coarse)').matches) return;
		e.preventDefault();
		void send();
	}

	function signIn(): void {
		closeSupport();
		openAuthDrawer('login', page.url.pathname);
	}

	function when(at: string): string {
		const d = new Date(at);
		return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && support.open) closeSupport();
	}}
/>

{#if support.open}
	<button type="button" class="backdrop" aria-label="Close" onclick={closeSupport}></button>
	<div class="drawer" role="dialog" aria-modal="true" aria-label="Talk to {BRAND}">
		<div class="drawer-header">
			<div class="brand">
				<img src="/assets/logo.svg" alt="" width="22" height="22" />
				<span>Talk to {BRAND}</span>
			</div>
			<button type="button" class="close" aria-label="Close" onclick={closeSupport}>
				<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
					<path d="M18 6 6 18M6 6l12 12" />
				</svg>
			</button>
		</div>

		{#if signedOut}
			<div class="signed-out">
				<p>Sign in and we can answer you here: the conversation is kept on your account.</p>
				<button type="button" class="btn btn-primary" onclick={signIn}>Sign in</button>
			</div>
		{:else}
			<div class="thread" bind:this={list}>
				{#if support.unavailable && shown.length === 0}
					<p class="note">The conversation could not be read just now. What you write still reaches us.</p>
				{:else if !support.loaded && shown.length === 0}
					<p class="note">Loading…</p>
				{:else if shown.length === 0}
					<p class="note">Tell us what is not working, ask us something, or say what you wish {BRAND} did. We see the page you were on and what you just did, so you need not describe it. Your agent can write here too, with submit-feedback.</p>
				{/if}
				{#each shown as m (m.id)}
					<div class="message" class:mine={m.author === 'user'}>
						<div class="words">{m.message}</div>
						<div class="meta">
							{m.author === 'user' ? 'You' : BRAND} · {when(m.at)}
							{#if m.id === sending}<span> · sending…</span>{/if}
						</div>
					</div>
				{/each}
			</div>
			<div class="composer">
				<textarea bind:this={composer} bind:value={draft} maxlength={SUPPORT_MESSAGE_MAX} rows="3" placeholder="What happened, or what would you like to tell us?" aria-label="Your message" onkeydown={onComposerKey}></textarea>
				<div class="row">
					<span class="count" class:low={remaining < 200}>{remaining}</span>
					<button type="button" class="btn btn-primary" onclick={send} disabled={!canSend}>{sending ? 'Sending…' : 'Send'}</button>
				</div>
			</div>
		{/if}
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		background: var(--color-backdrop);
		z-index: 1000;
		border: 0;
		padding: 0;
		cursor: default;
	}

	.drawer {
		position: fixed;
		top: 0;
		right: 0;
		height: 100dvh;
		width: 100vw;
		background: var(--color-bg-secondary);
		z-index: 1001;
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
	}

	@media (min-width: 481px) {
		.drawer {
			width: min(420px, 100vw);
			border-left: 1px solid var(--color-border);
		}
	}

	.drawer-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px 20px;
		border-bottom: 1px solid var(--color-border);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		font-weight: 600;
	}

	.close {
		display: inline-flex;
		color: var(--color-text-muted);
	}

	.close:hover {
		color: var(--color-text-primary);
	}

	.signed-out {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 14px;
		padding: 24px 20px;
		color: var(--color-text-secondary);
		font-size: 14px;
		line-height: 1.55;
	}

	.signed-out p,
	.note {
		margin: 0;
	}

	.thread {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 16px 20px;
	}

	.note {
		color: var(--color-text-muted);
		font-size: 13px;
		line-height: 1.55;
	}

	.message {
		max-width: 85%;
		align-self: flex-start;
		padding: 10px 12px;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		background: var(--color-bg-tertiary);
	}

	.message.mine {
		align-self: flex-end;
		border-color: var(--color-accent);
	}

	.words {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		color: var(--color-text-primary);
		font-size: 14px;
		line-height: 1.5;
	}

	.meta {
		margin-top: 6px;
		font-size: 11px;
		font-family: var(--font-mono);
		color: var(--color-text-muted);
	}

	.composer {
		padding: 12px 20px 16px;
		border-top: 1px solid var(--color-border);
	}

	.composer textarea {
		width: 100%;
		min-height: 72px;
		box-sizing: border-box;
		resize: vertical;
		padding: 10px 12px;
		font: inherit;
		font-size: 16px;
		color: var(--color-text-primary);
		background: var(--color-bg-tertiary);
		border: 1px solid var(--color-border);
		border-radius: 8px;
	}

	.composer textarea:focus {
		outline: none;
		border-color: var(--color-accent);
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-top: 10px;
	}

	.count {
		font-size: 12px;
		font-family: var(--font-mono);
		color: var(--color-text-muted);
	}

	.count.low {
		color: var(--color-warning);
	}
</style>
