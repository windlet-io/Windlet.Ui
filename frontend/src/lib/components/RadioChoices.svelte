<script lang="ts">
	interface Props {
		name: string;
		label?: string;
		options: { value: string; label: string }[];
		value: string;
		disabled?: boolean;
		onchoose: (value: string) => void;
	}

	let { name, label, options, value, disabled = false, onchoose }: Props = $props();
</script>

<div class="choices" role="radiogroup" aria-label={label}>
	{#each options as o (o.value)}
		<label class="choice">
			<input type="radio" {name} value={o.value} checked={value === o.value} {disabled} onchange={() => onchoose(o.value)} />
			{o.label}
		</label>
	{/each}
</div>

<style>
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 18px;
	}

	.choice {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.9rem;
		color: var(--color-text-hi);
		cursor: pointer;
	}
</style>
