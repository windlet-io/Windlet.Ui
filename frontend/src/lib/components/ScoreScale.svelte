<script lang="ts">
	interface Props {
		evalKey: string;
		percent: number;
		best: boolean;
		known: string[];
		measure: string;
		about: string;
	}

	let { evalKey = $bindable(), percent = $bindable(), best = $bindable(), known, measure, about }: Props = $props();

	const listId = `score-files-${Math.random().toString(36).slice(2)}`;
</script>

<div class="scale">
	<label class="field">
		<span>Score on</span>
		<input type="text" list={listId} bind:value={evalKey} placeholder="a file of your storage, such as data/eval.txt" maxlength="256" spellcheck="false" autocomplete="off" />
		<datalist id={listId}>
			{#each known as key (key)}<option value={key}></option>{/each}
		</datalist>
	</label>
	<label class="field share">
		<span>Last % of it</span>
		<input type="number" min="0.01" max="100" step="any" bind:value={percent} />
	</label>
	<label class="sort">
		<input type="checkbox" bind:checked={best} />
		<span>Best {measure.toLowerCase()} first</span>
	</label>
	<p class="hint">{about}</p>
</div>

<style>
	.scale {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
		padding: 12px 12px 0;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
		font-size: 0.8rem;
		color: var(--color-text-lo);
	}

	.field input {
		box-sizing: border-box;
		width: 100%;
		font: inherit;
		font-size: 16px;
		padding: 7px 10px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
	}

	.field input:hover {
		border-color: var(--color-success);
	}

	.sort {
		display: flex;
		gap: 6px;
		align-items: center;
		font-size: 0.85rem;
		color: var(--color-text-hi);
		cursor: pointer;
	}

	.sort:hover span {
		text-decoration: underline;
	}

	.sort input {
		accent-color: var(--color-success);
	}

	.hint {
		margin: 0;
		font-size: 0.8rem;
		line-height: 1.4;
		color: var(--color-text-lo);
	}

	@media (min-width: 768px) {
		.scale {
			grid-template-columns: minmax(0, 1fr) 7rem auto;
			align-items: end;
		}

		.field input {
			font-size: 0.9rem;
		}

		.hint {
			grid-column: 1 / -1;
		}
	}
</style>
