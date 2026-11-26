<script lang="ts">
	import { page } from '$app/state';
	import type { CommandAccepted, NodeOnboardingScript } from '#lib/apiTypes.js';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { formatTime } from '#lib/format.js';
	import { guideHref } from '#lib/docs.js';
	import { nodeNameOf, RENT_HINT } from '#lib/keys.js';
	import { needLabel } from '#lib/nodeInstall.js';
	import { recheckSession } from '#lib/state/session.svelte.js';
	import ContentCard from './ContentCard.svelte';
	import CopyLine from './CopyLine.svelte';

	let { onsent }: { onsent: () => void } = $props();

	let nameInput = $state('');
	let sending = $state(false);
	let error = $state('');
	let issued = $state.raw<NodeOnboardingScript | null>(null);

	async function bringOn() {
		const node = nodeNameOf(nameInput);
		if (!node) {
			error = 'A node name is one word of lowercase letters, digits and hyphens, such as lab-a.';
			return;
		}
		if (sending || issued) return;
		sending = true;
		error = '';
		try {
			const done = await postOwn<CommandAccepted & { answer?: NodeOnboardingScript }>(page.url.pathname, { action: 'onboard-node', node });
			issued = done.answer ?? null;
			nameInput = '';
			onsent();
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			error = err instanceof OwnFetchError ? err.message : 'The command could not be sent. Check your connection and try again.';
		} finally {
			sending = false;
		}
	}
</script>

<ContentCard title="Bring a machine on" subtitle="One paste: name the node, then run the script on the machine as root. The machine makes its own key, claims the node, and takes this account's orders with nothing more to do." info>
	{#if issued}
		<section class="script" aria-label="The startup script for {issued.node}">
			<p class="warn">Shown once, and it holds a token that works once, until {formatTime(issued.expires_at)}. Keep it where only you can read it.</p>
			<CopyLine text={issued.startup_script} label="Copy script" block />
			<p class="hint">{issued.note}</p>
			{#if issued.needs.length > 0}
				<ul class="needs" aria-label="What the machine needs for each offer">
					{#each issued.needs as need (need.offer)}
						<li><span class="mono">{needLabel(need)}</span>: {need.disk_gib} GiB disk, {need.memory_gib} GiB memory</li>
					{/each}
				</ul>
			{/if}
			<button type="button" class="btn-secondary" onclick={() => (issued = null)}>I have it</button>
		</section>
	{:else}
		<form
			onsubmit={(e) => {
				e.preventDefault();
				void bringOn();
			}}
		>
			<label for="machine-name">The node's name: lowercase letters, digits and hyphens</label>
			<div class="row">
				<input id="machine-name" name="machine" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="64" placeholder="lab-a" bind:value={nameInput} />
				<button class="btn-primary" type="submit" disabled={sending}>Get the startup script</button>
			</div>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<p class="hint">{RENT_HINT} <a href={guideHref('connect-a-machine')}>How it works</a>.</p>
		</form>
	{/if}
</ContentCard>

<style>
	.script {
		display: flex;
		flex-direction: column;
		gap: 10px;
		min-width: 0;
		align-items: stretch;
	}

	.script button {
		align-self: flex-start;
	}

	.warn,
	.hint,
	.needs {
		margin: 0;
		font-size: 0.85rem;
	}

	.needs {
		padding-left: 18px;
		color: var(--color-text-lo);
	}

	.warn {
		color: var(--color-text-med);
	}

	.hint {
		color: var(--color-text-lo);
	}

	form .hint {
		margin-top: 8px;
	}

	label {
		display: block;
		font-size: 0.82rem;
		color: var(--color-text-med);
		margin-bottom: 6px;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.row input {
		flex: 1 1 180px;
		min-width: 0;
		box-sizing: border-box;
		font-size: 16px;
		padding: 9px 12px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
	}

	.row button {
		flex: 0 0 auto;
	}

	.error {
		margin: 8px 0 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	@media (min-width: 641px) {
		.row input {
			font-size: 0.9rem;
		}
	}
</style>
