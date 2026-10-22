<script lang="ts">
	import type { WorkloadOutcome, WorkloadPhase } from '#lib/apiTypes.js';
	import { PHASE_LABEL } from '#lib/phases.js';

	let { phase, outcome = null }: { phase: WorkloadPhase; outcome?: WorkloadOutcome | null } = $props();

	const tone = $derived(
		phase === 'running' ? 'success' : phase === 'ended' ? (outcome === 'finished' ? 'neutral' : 'danger') : 'warning'
	);
	const text = $derived(phase === 'ended' && outcome ? outcome.charAt(0).toUpperCase() + outcome.slice(1) : PHASE_LABEL[phase]);
</script>

<span class="phase status-line {tone === 'neutral' ? '' : tone}">
	<span class="status-dot {tone === 'neutral' ? '' : tone}" class:live={phase !== 'ended'} aria-hidden="true"></span>
	{text}
</span>
