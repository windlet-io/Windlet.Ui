<script lang="ts">
	import { page } from '$app/state';
	import type { CommandAccepted, NodeSetting } from '#lib/apiTypes.js';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { fieldText, parseSetting, scaleOf, settingAlreadyAsked, settingNow, type SettingScale } from '#lib/nodeSettings.js';
	import { recheckSession } from '#lib/state/session.svelte.js';

	interface Props {
		setting: NodeSetting;
		node: string;
		onchanged: () => Promise<void>;
	}

	let { setting, node, onchanged }: Props = $props();

	const id = $props.id();
	let draft = $state<{ text: string; scale: SettingScale } | null>(null);
	let sent = $state<number | null | undefined>(undefined);
	let asked = $state<number | null | undefined>(undefined);
	let sending = $state(false);
	let error = $state('');

	const base = $derived(setting.set ?? setting.value);
	const flag = $derived(setting.unit === 'flag');
	const scale = $derived(draft?.scale ?? scaleOf(setting, base));
	const text = $derived(draft?.text ?? (base === null ? '' : fieldText(base, scale)));
	const on = $derived((sent ?? base) === 1);
	const held = $derived(asked === undefined ? base : (asked ?? setting.value));
	const changed = $derived(draft !== null && draft.text.trim() !== '' && draft.text.trim() !== (held === null ? '' : fieldText(held, draft.scale)));

	$effect(() => {
		if (asked !== undefined && setting.set === asked) asked = undefined;
	});

	$effect(() => {
		if (sent !== undefined && setting.set === sent) {
			sent = undefined;
			draft = null;
		}
	});

	function edit(value: string) {
		draft = { text: value, scale };
		sent = undefined;
		error = '';
	}

	async function send(value: number | null) {
		if (sending) return;
		sending = true;
		error = '';
		try {
			await postOwn<CommandAccepted>(page.url.pathname, { action: 'set-node-setting', node, name: setting.name, value });
			sent = value;
			asked = value;
			if (value === null) draft = null;
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			error = err instanceof OwnFetchError ? err.message : 'The setting could not be changed. Check your connection and try again.';
		} finally {
			await onchanged();
			sending = false;
		}
	}

	function save(e: SubmitEvent) {
		e.preventDefault();
		if (!draft || sending) return;
		const value = parseSetting(draft.text, setting, draft.scale);
		if (typeof value === 'string') {
			error = value;
			return;
		}
		if (settingAlreadyAsked(value, setting.set, asked)) {
			draft = null;
			error = '';
			return;
		}
		void send(value);
	}

	function toggle() {
		const value = on ? 0 : 1;
		if (!settingAlreadyAsked(value, setting.set, asked)) void send(value);
	}
</script>

<div class="setting">
	<div class="words">
		<p class="name">
			<span id={`${id}-label`}>{setting.label}</span>
			{#if setting.pinned}<span class="chip neutral">Pinned</span>{/if}
		</p>
		<p class="hint">{setting.description}</p>
		<p class="now">
			Runs on now: <strong>{settingNow(setting, setting.value)}</strong>{#if setting.set !== null}; you set <strong>{settingNow(setting, setting.set)}</strong>{:else}, the machine's own{/if}
		</p>
		{#if setting.refused}
			<p class="refused" role="status"><strong>The node would not take it.</strong> {setting.refused}</p>
		{/if}
	</div>
	<div class="control">
		{#if setting.pinned}
			<p class="hint">The machine's owner keeps this in the machine's env file, so it is not changed here.</p>
		{:else}
			{#if flag}
				<button type="button" class="switch" class:on role="switch" aria-checked={on} aria-labelledby={`${id}-label`} disabled={sending} onclick={toggle}>
					<span class="thumb"></span>
				</button>
			{:else}
				<form class="field" onsubmit={save}>
					<input type="text" inputmode={scale.whole ? 'numeric' : 'decimal'} autocomplete="off" aria-labelledby={`${id}-label`} aria-invalid={error !== ''} value={text} disabled={sending} oninput={(e) => edit(e.currentTarget.value)} />
					<span class="unit">{scale.many}</span>
					<button type="submit" class="btn-secondary small" disabled={sending || !changed}>{sending ? 'Saving…' : 'Save'}</button>
				</form>
			{/if}
			{#if setting.set !== null}
				<button type="button" class="use-own" disabled={sending} onclick={() => send(null)}>Use the machine's own</button>
			{/if}
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			{#if sent !== undefined}<p class="hint" role="status">Saved.</p>{/if}
		{/if}
	</div>
</div>

<style>
	.setting {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
		padding: 12px 0;
		border-top: 1px solid var(--color-border);
	}

	.words,
	.control {
		min-width: 0;
	}

	.name {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-weight: 600;
		font-size: 0.9rem;
		color: var(--color-text-hi);
	}

	.hint,
	.now,
	.refused,
	.error {
		margin: 4px 0 0;
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}

	.hint {
		color: var(--color-text-lo);
	}

	.now {
		color: var(--color-text-med);
	}

	.refused,
	.error {
		color: var(--color-danger);
	}

	.control .hint:first-child {
		margin-top: 0;
	}

	.field {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.field input {
		flex: 1 1 96px;
		min-width: 0;
		box-sizing: border-box;
		font-size: 16px;
		padding: 7px 10px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
	}

	.unit {
		font-size: 0.85rem;
		color: var(--color-text-med);
	}

	.small {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.switch {
		position: relative;
		display: inline-block;
		width: 44px;
		height: 24px;
		padding: 0;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		background: var(--color-surface-subtle);
		cursor: pointer;
	}

	.switch.on {
		background: var(--color-accent);
		border-color: var(--color-accent);
	}

	.switch:disabled {
		opacity: 0.5;
		cursor: default;
	}

	.switch:focus-visible {
		outline: 2px solid var(--color-success);
		outline-offset: 1px;
	}

	.thumb {
		position: absolute;
		top: 2px;
		left: 2px;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--color-text-hi);
		transition: transform 150ms ease-out;
	}

	.switch.on .thumb {
		transform: translateX(20px);
	}

	.use-own {
		display: block;
		margin-top: 6px;
		padding: 2px 0;
		border: 0;
		background: none;
		font-size: 0.82rem;
		color: var(--color-accent);
		text-align: left;
		cursor: pointer;
	}

	.use-own:disabled {
		opacity: 0.5;
		cursor: default;
	}

	@media (prefers-reduced-motion: reduce) {
		.thumb {
			transition: none;
		}
	}

	@container node-settings (min-width: 620px) {
		.setting {
			grid-template-columns: minmax(0, 1fr) minmax(0, 260px);
			gap: 24px;
		}
	}

	@media (min-width: 641px) {
		.field input {
			font-size: 0.9rem;
		}
	}
</style>
