<script lang="ts">
	import type { Expiry } from '#lib/apiTypes.js';
	import { expiryBy, expiryLabel, KEEP_CHOICES, untilOf, type KeepChoice } from '#lib/expiry.js';
	import { postOwn } from '#lib/fetchOwn.js';
	import { handlePromiseError } from '#lib/handlePromiseError.js';

	interface Props {
		path: string;
		target: { key: string } | { order: string };
		expiresAt: string | null;
		expiry?: Expiry;
		onchanged: () => unknown;
	}

	let { path, target, expiresAt, expiry, onchanged }: Props = $props();

	let working = $state(false);
	const name = $derived('key' in target ? target.key : target.order);

	async function choose(e: Event & { currentTarget: HTMLSelectElement }) {
		const select = e.currentTarget;
		const choice = select.value as KeepChoice;
		select.value = '';
		if (!choice || working) return;
		working = true;
		try {
			await postOwn(path, { action: 'set-expiry', ...target, until: untilOf(choice) });
			await onchanged();
		} catch (err) {
			handlePromiseError(err, 'Could not change how long it is kept.');
		} finally {
			working = false;
		}
	}
</script>

<span class="expiry">
	<span class="when" class:kept={expiresAt === null} title={expiryBy(expiry)}>{working ? 'Changing…' : expiryLabel(expiresAt)}</span>
	<select aria-label={`How long ${name} is kept`} disabled={working} onchange={choose}>
		<option value="" selected>Change…</option>
		{#each KEEP_CHOICES as c (c.value)}<option value={c.value}>{c.label}</option>{/each}
	</select>
</span>

<style>
	.expiry {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		max-width: 100%;
		font-size: 0.82rem;
	}

	.when {
		white-space: nowrap;
	}

	.kept {
		color: var(--color-text-med);
	}

	select {
		max-width: 100%;
		padding: 3px 6px;
		font: inherit;
		font-size: 0.78rem;
		color: var(--color-text-hi);
		background: var(--color-bg-secondary);
		border: 1px solid var(--color-border);
		border-radius: 6px;
		cursor: pointer;
	}

	select:hover:not(:disabled) {
		border-color: var(--color-accent);
	}
</style>
