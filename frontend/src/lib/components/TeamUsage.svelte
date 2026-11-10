<script lang="ts">
	import { onMount } from 'svelte';
	import type { Usage } from '#lib/apiTypes.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatHours, formatPercent } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { PERIODS, cardRows, fromFor, memberRows, type Period } from '#lib/teamUsage.js';
	import ContentCard from './ContentCard.svelte';
	import EmptyState from './EmptyState.svelte';
	import LoadState from './LoadState.svelte';
	import ViewToggle from './ViewToggle.svelte';

	let { accountId }: { accountId: string } = $props();

	const res = new OwnResource<Usage>();
	res.rereadOnRunEdges();
	let period = $state<Period>('week');
	let readFor = $state<Period | null>(null);

	function read(): void {
		const asked = period;
		void res.load(
			() => `${accountHref(accountId, 'host/usage')}?from=${encodeURIComponent(fromFor(period, Date.now()))}`,
			() => (readFor = asked)
		);
	}

	onMount(() => {
		read();
		return () => res.dispose();
	});

	const cards = $derived(cardRows(res.data));
	const members = $derived(memberRows(res.data));
</script>

<ContentCard title="Who used them" info subtitle="Each card's time running jobs and the share of the period it was busy, and who ran them, from the orders that ran.">
	{#snippet actions()}
		<ViewToggle views={PERIODS.map(({ id, label }) => ({ id, label }))} bind:active={period} label="Period" onselect={() => read()} />
	{/snippet}
	<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => read()} signInBody="Sign in to see who used your machines." />
	{#if res.data && readFor === period}
		{#if cards === null}
			<p class="muted small">The cards could not be read just now. The rest stands; try again in a moment.</p>
		{:else if cards.length === 0}
			<EmptyState title="No card yet" description="A node's cards show here once it reports them." />
		{:else}
			<div class="table-scroll" {@attach fitTable}>
				<table class="data-table">
					<thead>
						<tr>
							<th>Node</th>
							<th>Card</th>
							<th class="right">GPU time</th>
							<th>Busy</th>
						</tr>
					</thead>
					<tbody>
						{#each cards as c (c.key)}
							<tr>
								<td data-label="Node" class="name">{c.node}</td>
								<td data-label="Card">{c.model}</td>
								<td data-label="GPU time" class="num right">{formatHours(c.seconds)}</td>
								<td data-label="Busy">
									{#if c.busy === null}
										<span class="muted">—</span>
									{:else}
										<span class="busy">
											<span class="bar" role="meter" aria-label={`${c.model} on ${c.node}: share of the period busy`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(Math.min(1, c.busy) * 100)}>
												<span class="fill" style:width={`${Math.min(1, c.busy) * 100}%`}></span>
											</span>
											<span class="num">{formatPercent(c.busy)}</span>
										</span>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}

		{#if members.length === 0}
			<p class="muted small after">Nobody ran a job in this period.</p>
		{:else}
			<div class="table-scroll after" {@attach fitTable}>
				<table class="data-table">
					<thead>
						<tr>
							<th>Who</th>
							<th>How</th>
							<th class="right">GPU time</th>
							<th class="right">Jobs</th>
						</tr>
					</thead>
					<tbody>
						{#each members as m (m.key)}
							<tr>
								<td data-label="Who" class="name">{m.who}</td>
								<td data-label="How">{m.how}</td>
								<td data-label="GPU time" class="num right">{formatHours(m.seconds)}</td>
								<td data-label="Jobs" class="num right">{m.jobs}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	{/if}
</ContentCard>

<style>
	.name {
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.small {
		font-size: 0.85rem;
		margin: 0;
	}

	.after {
		margin-top: 16px;
	}

	.busy {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.bar {
		display: inline-block;
		width: 96px;
		height: 6px;
		border-radius: 999px;
		background: var(--color-surface-subtle);
		overflow: hidden;
	}

	.fill {
		display: block;
		height: 100%;
		background: var(--color-accent);
	}
</style>
