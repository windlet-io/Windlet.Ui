<script lang="ts">
	import { toast } from 'svelte-5-french-toast';

	interface Props {
		label: string;
		command: string;
	}

	let { label, command }: Props = $props();
</script>

<button
	type="button"
	class="btn-secondary mock-action"
	title="Preview: the UI does not send this yet. Your agent sends {command}."
	onclick={() => toast(`Preview only: nothing was sent. Your agent does this today with ${command}.`, { icon: 'ⓘ' })}
>
	{label}
	<span class="chip neutral">Preview</span>
</button>
