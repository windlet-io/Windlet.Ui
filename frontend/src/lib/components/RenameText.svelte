<script lang="ts">
	interface Props {
		label: string;
		value: string;
		placeholder?: string;
		max: number;
		hint?: string;
		save: (value: string) => Promise<string | null>;
	}

	let { label, value, placeholder = '', max, hint = '', save }: Props = $props();

	let open = $state(false);
	let draft = $state('');
	let saving = $state(false);
	let error = $state('');
	let field: HTMLInputElement | undefined = $state();

	function start() {
		draft = value;
		error = '';
		open = true;
		queueMicrotask(() => field?.focus());
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		saving = true;
		error = '';
		const refused = await save(draft.trim());
		saving = false;
		if (refused) error = refused;
		else open = false;
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') open = false;
	}
</script>

{#if open}
	<form class="rename" onsubmit={submit}>
		<input bind:this={field} bind:value={draft} type="text" maxlength={max} {placeholder} aria-label={label} disabled={saving} {onkeydown} />
		<button class="btn-secondary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
		<button class="link" type="button" disabled={saving} onclick={() => (open = false)}>Cancel</button>
		{#if hint}<span class="hint">{hint}</span>{/if}
		{#if error}<span class="error" role="alert">{error}</span>{/if}
	</form>
{:else}
	<button class="link start" type="button" aria-label={label} onclick={start}>Rename</button>
{/if}

<style>
	.rename {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.25rem;
	}

	.rename input {
		flex: 1 1 100%;
		min-width: 0;
	}

	.start {
		align-self: flex-start;
	}

	.start:hover,
	.rename .link:hover {
		text-decoration: underline;
	}

	.hint,
	.error {
		flex-basis: 100%;
		font-size: 0.85em;
	}

	.hint {
		color: var(--color-text-lo);
	}

	.error {
		color: var(--color-danger);
	}

	@media (min-width: 768px) {
		.rename input {
			flex: 1 1 16rem;
		}
	}
</style>
