<script lang="ts">
	import type { Menu } from '#lib/apiTypes.js';
	import type { OrderPick } from '#lib/catalogue.js';
	import { formatBytes, formatTime } from '#lib/format.js';
	import { orderableModels } from '#lib/menu.js';
	import { appliedQuery, idleSince, machineGroups, SEARCH_FROM, shortDeviceId, type Machine } from '#lib/nodes.js';
	import { imageName } from '#lib/orderRows.js';
	import ContentCard from './ContentCard.svelte';
	import EmptyState from './EmptyState.svelte';

	interface Props {
		machines: Machine[];
		menu: Menu | null;
		unavailable?: boolean;
		nodesUnavailable?: boolean;
		nodeHref: (node: string) => string;
		orderHref: (order: string) => string;
		bringOnHref: string;
		allHref: string;
		trainHref: string;
		modelsHref: string;
		onpick?: (pick: OrderPick) => void;
	}

	let { machines, menu, unavailable = false, nodesUnavailable = false, nodeHref, orderHref, bringOnHref, allHref, trainHref, modelsHref, onpick }: Props = $props();

	const ABOUT = 'Each machine here with its cards, and what each card runs now. Open a machine for its readings, settings and the orders it ran. An order of a card runs only on these machines, at no price.';

	const orderable = $derived(orderableModels(menu));
	let query = $state('');
	let showAway = $state(false);
	const searchable = $derived(machines.length > SEARCH_FROM);
	const shownQuery = $derived(appliedQuery(machines.length, query));
	const groups = $derived(machineGroups(machines, shownQuery));
	const searching = $derived(shownQuery.trim().length > 0);
</script>

{#snippet links()}
	<span class="links">
		<a class="btn-secondary link" href={trainHref}>Train</a>
		<a class="btn-secondary link" href={modelsHref}>Talk to a model</a>
	</span>
{/snippet}

<ContentCard title="Your machines" info subtitle={ABOUT} actions={links}>
	{#if machines.length === 0 && nodesUnavailable}
		<EmptyState title="Your machines could not be read" description="Your orders are current; your machines show again on the next reading." />
	{:else if machines.length === 0}
		<EmptyState title="No machines yet" description="Bring a machine on: its cards show here, and an order of one runs on it at no price." />
		<p class="bring"><a class="btn-secondary" href={bringOnHref}>Bring a machine on</a></p>
	{:else}
		{#if nodesUnavailable}<p class="notice muted" role="status">Your machines could not be read just now: these are as last read, and are read again with the next change.</p>{/if}
		{#if unavailable}<p class="notice muted" role="status">Your cards could not be read for ordering; what each runs shows, and Order comes back on the next reading.</p>{/if}
		{#if searchable}
			<input class="search" type="search" bind:value={query} placeholder="Find a machine or a card" aria-label="Find a machine by its name or a card's model" />
		{/if}
		{#if searching && groups.tiles.length + groups.waiting.length + groups.away.length === 0}
			<p class="muted notice">No machine or card matches.</p>
		{/if}
		{#if groups.tiles.length > 0}
			<div class="grid">
				{#each groups.tiles as m (m.node.name)}
					{@const idle = idleSince(m.node)}
					<article class="tile" class:down={m.blocked !== null} aria-label={`Machine ${m.node.name}`}>
						<header class="head">
							<a class="name mono stretched" href={nodeHref(m.node.name)}>{m.node.name}</a>
							<span class="status-line {m.badge.tone}"><span class="status-dot {m.badge.tone}" class:live={m.badge.live}></span>{m.badge.label}</span>
							<span class="count muted">{m.busy} of {m.cards.length} {m.cards.length === 1 ? 'card' : 'cards'} busy</span>
						</header>
						{#if m.badge.closed || m.badge.held || m.badge.draining || idle || m.blocked}
							<p class="chips">
								{#if m.badge.closed}<span class="chip neutral">Closed</span>{/if}
								{#if m.badge.held}<span class="chip danger">Held: build too old</span>{:else if m.badge.draining}<span class="chip warning">Upgrading</span>{/if}
								{#if idle}<span class="chip warning">Idle since {formatTime(idle)}</span>{/if}
								{#if m.blocked && !m.badge.closed && !m.badge.held && !m.badge.draining}<span class="muted why">No order goes here: {m.blocked}</span>{/if}
							</p>
						{/if}
						<ul class="cards">
							{#each m.cards as c (c.id)}
								<li class="card">
									<div class="what">
										<span class="model">{c.model}</span>
										<span class="muted spec"><span class="mono" title={c.id}>{shortDeviceId(c.id)}</span> · {formatBytes(c.memory_bytes)}</span>
									</div>
									<div class="now">
										{#if (c.now === 'running' || c.now === 'starting') && c.order}
											<a class="run {c.now}" href={orderHref(c.order.order)} title={c.order.image ?? undefined}>
												<span class="status-dot {c.now === 'running' ? 'success' : 'warning'} live"></span>
												<span class="run-text">
													<span class="run-label">{c.now === 'running' ? 'Running' : 'Getting ready'} <span class="mono">{imageName(c.order.image) ?? c.order.order.slice(0, 8)}</span></span>
													{#if c.order.started_at}<span class="muted since">since {formatTime(c.order.started_at)}</span>{/if}
												</span>
											</a>
										{:else if c.now === 'free'}
											<span class="status-line success"><span class="status-dot success"></span>Free</span>
										{:else if c.now === 'held'}
											<span class="status-line warning"><span class="status-dot warning"></span>Held by its owner</span>
										{:else if c.now === 'full'}
											<span class="full">
												<span class="status-line warning"><span class="status-dot warning"></span>No room now</span>
												{#if c.why}<span class="muted why-card">{c.why.replace(/^no room now: /, '')}</span>{/if}
											</span>
										{:else}
											<span class="status-line"><span class="status-dot"></span>Not taking orders</span>
										{/if}
										{#if onpick && orderable.has(c.model) && c.firstOfModel}
											<button type="button" class="btn-secondary order" aria-label={`Order ${c.model}`} onclick={() => onpick({ kind: 'model', id: c.model })}>Order</button>
										{/if}
									</div>
								</li>
							{/each}
						</ul>
					</article>
				{/each}
			</div>
		{/if}
		{#if groups.waiting.length > 0}
			<div class="bare">
				<span class="muted label">Waiting for its first report</span>
				{#each groups.waiting as m (m.node.name)}
					<a class="bare-chip" href={nodeHref(m.node.name)}><span class="status-dot {m.badge.tone}"></span><span class="mono">{m.node.name}</span></a>
				{/each}
			</div>
		{/if}
		{#if groups.away.length > 0}
			<div class="bare">
				{#if searching}
					<span class="muted label">Lost or without a card</span>
				{:else}
					<button type="button" class="fold" aria-expanded={showAway} onclick={() => (showAway = !showAway)}>
						{showAway ? 'Hide' : 'Show'} {groups.away.length} lost or without a card
					</button>
				{/if}
				{#if showAway || searching}
					{#each groups.away as m (m.node.name)}
						<a class="bare-chip" href={nodeHref(m.node.name)}>
							<span class="status-dot {m.badge.tone}"></span>
							<span class="mono">{m.node.name}</span>
							<span class="muted">{m.node.state === 'lost' ? 'Lost' : 'No card'}</span>
						</a>
					{/each}
				{/if}
			</div>
		{/if}
	{/if}
	<p class="more">
		<a class="more-link" href={allHref}>All machines, retired ones and who used them</a>
		{#if machines.length > 0}<a class="more-link" href={bringOnHref}>Bring a machine on</a>{/if}
	</p>
</ContentCard>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
		gap: 14px;
	}

	.tile {
		position: relative;
		container-type: inline-size;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 14px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--color-surface-tint);
		transition:
			border-color 0.15s ease,
			background 0.15s ease,
			transform 0.15s ease;
	}

	.tile:hover,
	.tile:focus-within {
		border-color: var(--color-row-active-border);
		background: var(--color-row-hover-bg);
	}

	.tile:hover {
		transform: translateY(-1px);
	}

	.tile.down {
		opacity: 0.75;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.name {
		font-weight: 600;
		font-size: 0.95rem;
		color: var(--color-text-hi);
	}

	.stretched::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--radius-card);
	}

	.tile:hover .name {
		color: var(--color-accent);
	}

	.count {
		width: 100%;
		font-size: 0.78rem;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin: 0;
	}

	.why {
		font-size: 0.78rem;
	}

	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		border-top: 1px solid var(--color-border);
	}

	.card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
		padding: 10px 0;
		border-bottom: 1px solid var(--color-border);
	}

	.card:last-child {
		border-bottom: none;
		padding-bottom: 0;
	}

	.what {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.model {
		font-weight: 600;
		color: var(--color-text-hi);
		font-size: 0.86rem;
	}

	.spec,
	.since {
		font-size: 0.74rem;
	}

	.now {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		width: 100%;
		font-size: 0.82rem;
	}

	.run,
	.order,
	.spec .mono {
		position: relative;
		z-index: 1;
	}

	.full {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.why-card {
		font-size: 0.74rem;
		white-space: normal;
		max-width: 260px;
	}

	.run {
		display: inline-flex;
		align-items: center;
		min-width: 0;
		gap: 8px;
		padding: 4px 8px;
		border-radius: var(--radius-btn);
		border: 1px solid transparent;
		color: var(--color-text-hi);
		text-decoration: none;
	}

	.run.running {
		background: var(--color-success-bg);
	}

	.run.starting {
		background: var(--color-warning-bg);
	}

	.run:hover {
		border-color: var(--color-row-active-border);
		color: var(--color-text-hi);
	}

	.run-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.25;
	}

	.run-label {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}

	.order {
		min-height: 36px;
		padding: 6px 14px;
		font-size: 0.8rem;
	}

	.bare {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 14px;
		padding-top: 12px;
		border-top: 1px solid var(--color-border);
	}

	.label {
		font-size: 0.78rem;
		margin-right: 4px;
	}

	.bare-chip {
		min-height: 32px;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		font-size: 0.78rem;
		color: var(--color-text-med);
		text-decoration: none;
		transition:
			border-color 0.15s ease,
			background 0.15s ease;
	}

	.bare-chip:hover {
		border-color: var(--color-row-active-border);
		background: var(--color-row-hover-bg);
		color: var(--color-text-hi);
	}

	.notice {
		font-size: 0.82rem;
	}

	.search {
		width: 100%;
		margin-bottom: 12px;
		padding: 7px 12px;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		background: var(--color-surface-tint);
		color: var(--color-text-hi);
		font: inherit;
		font-size: 0.85rem;
	}

	.search:focus-visible {
		outline: 2px solid var(--color-success);
		outline-offset: 1px;
	}

	.fold {
		min-height: 32px;
		background: none;
		border: none;
		padding: 4px 0;
		color: var(--color-text-med);
		font-size: 0.8rem;
		cursor: pointer;
	}

	.fold:hover {
		color: var(--color-accent);
	}

	.bring {
		margin-top: 10px;
	}

	.more {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 18px;
		margin: 14px 0 0;
		padding-top: 10px;
		border-top: 1px solid var(--color-border);
		font-size: 0.8rem;
	}

	.more-link {
		min-height: 32px;
		display: inline-flex;
		align-items: center;
		color: var(--color-text-med);
		text-decoration: none;
	}

	.more-link:hover,
	.more-link:focus-visible {
		color: var(--color-accent);
		text-decoration: underline;
	}

	.links {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.link {
		min-height: 32px;
		display: inline-flex;
		align-items: center;
		padding: 5px 12px;
		font-size: 0.78rem;
		text-decoration: none;
	}

	@container (min-width: 460px) {
		.card {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			gap: 12px;
		}

		.what {
			flex: 0 1 auto;
			min-width: min(11rem, 40%);
		}

		.now {
			width: auto;
			flex: 0 1 auto;
			min-width: 0;
			justify-content: flex-end;
		}

		.order {
			min-height: 0;
			padding: 5px 12px;
			font-size: 0.78rem;
		}
	}

	@media (min-width: 560px) {
		.count {
			width: auto;
			margin-left: auto;
		}

		.search {
			width: min(100%, 420px);
		}
	}
</style>
