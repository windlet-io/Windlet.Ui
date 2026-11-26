<script lang="ts">
	import InfoToggle from '#lib/components/InfoToggle.svelte';

	interface Props {
		label: string;
		text: string;
	}

	let { label, text }: Props = $props();

	const id = $props.id();
	let shown = $state(false);
</script>

<div class="intro">
	<div class="row">
		<span class="label">{label}</span>
		<InfoToggle {shown} controls={`${id}-text`} {label} ontoggle={() => (shown = !shown)} />
	</div>
	<p class="text" id={`${id}-text`} hidden={!shown}>{text}</p>
</div>

<style>
	.intro {
		padding-left: 1rem;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 0.85rem;
		color: var(--color-text-med);
	}

	.text {
		margin: 4px 0 0;
		max-width: 70ch;
		font-size: 0.9rem;
		color: var(--color-text-med);
	}

	.text[hidden] {
		display: none;
	}
</style>
