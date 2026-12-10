<script lang="ts">
	import { page } from '$app/state';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import ModelsPanel from '#lib/components/ModelsPanel.svelte';
	import OwnModels from '#lib/components/OwnModels.svelte';
	import RunsPanel from '#lib/components/RunsPanel.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import TrainPanel from '#lib/components/TrainPanel.svelte';

	const accountId = $derived(page.params.accountId ?? '');
	const SECTIONS = [
		{ id: 'train', label: 'Train' },
		{ id: 'runs', label: 'Runs' },
		{ id: 'models', label: 'Models' }
	];
	let section = $state('train');
	let modelsSeen = $state(false);
	let runsSeen = $state(false);
	$effect(() => {
		if (section === 'models') modelsSeen = true;
		if (section === 'runs') runsSeen = true;
	});
	const pickedModel = $derived(page.url.searchParams.get('model'));
</script>

<PageIntro label="About the Playground" text="Try your GPUs on a ready job: pick what to run, change what it explains, and it runs on one of the machines here as an ordinary order you can follow live. Then load what it trained and talk to it." />

<div class="sections">
	<Tabs tabs={SECTIONS} bind:active={section} label="Playground" />
</div>

<div id="panel-models" role="tabpanel" aria-labelledby="tab-models" class="panel-section" hidden={section !== 'models'}>
	{#if modelsSeen || pickedModel}
		<ModelsPanel {accountId} picked={pickedModel} />
		<OwnModels {accountId} />
	{/if}
</div>

<div id="panel-runs" role="tabpanel" aria-labelledby="tab-runs" class="panel-section" hidden={section !== 'runs'}>
	{#if runsSeen}
		<RunsPanel {accountId} />
	{/if}
</div>

<div id="panel-train" role="tabpanel" aria-labelledby="tab-train" class="panel-section" hidden={section !== 'train'}>
	<TrainPanel {accountId} />
</div>

<style>
	.sections {
		flex-shrink: 0;
	}

	.panel-section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
	}

	.panel-section[hidden] {
		display: none;
	}
</style>
