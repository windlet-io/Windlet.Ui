<script lang="ts">
	import type { Menu } from '#lib/apiTypes.js';
	import type { OrderPick } from '#lib/catalogue.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatBytes, formatTime } from '#lib/format.js';
	import { orderableModels } from '#lib/menu.js';
	import { idleSince, shortDeviceId, type Machine } from '#lib/nodes.js';
	import { imageName } from '#lib/orderRows.js';
	import ContentCard from './ContentCard.svelte';
	import EmptyState from './EmptyState.svelte';

	interface Props {
		machines: Machine[];
		menu: Menu | null;
		unavailable?: boolean;
		nodeHref: (node: string) => string;
		orderHref: (order: string) => string;
		bringOnHref: string;
		onpick?: (pick: OrderPick) => void;
	}

	let { machines, menu, unavailable = false, nodeHref, orderHref, bringOnHref, onpick }: Props = $props();

	const ABOUT = 'Each machine of yours with its cards, and what each card runs now. Open a machine for its readings, settings and the orders it ran. An order of a card runs only on your machines, at no price.';

	const orderable = $derived(orderableModels(menu));
	const firstOfModel = (m: Machine, i: number) => m.cards.findIndex((c) => c.model === m.cards[i]!.model) === i;
</script>

<ContentCard title="Your machines" info subtitle={ABOUT}>
	{#if machines.length === 0}
		<EmptyState title="No machines yet" description="Bring a machine of yours on: its cards show here, and an order of one runs on it at no price." />
		<p class="bring"><a class="btn-secondary" href={bringOnHref}>Bring a machine on</a></p>
	{:else}
		{#if unavailable}<p class="notice muted" role="status">Your cards could not be read for ordering; what each runs shows, and Order comes back on the next reading.</p>{/if}
		<div class="machines">
			{#each machines as m (m.node.name)}
				{@const idle = idleSince(m.node)}
				<section class="machine" aria-label={`Machine ${m.node.name}`}>
					<header class="head">
						<a class="name mono" href={nodeHref(m.node.name)}>{m.node.name}</a>
						<span class="status-line {m.badge.tone}"><span class="status-dot {m.badge.tone}" class:live={m.badge.live}></span>{m.badge.label}</span>
						{#if m.badge.closed}<span class="chip neutral">Closed</span>{/if}
						{#if m.badge.held}<span class="chip danger">Held: build too old</span>{:else if m.badge.draining}<span class="chip warning">Upgrading</span>{/if}
						{#if idle}<span class="chip warning">Idle since {formatTime(idle)}</span>{/if}
					</header>
					{#if m.cards.length === 0}
						<p class="muted none">No card reported yet.</p>
					{:else}
						<div class="table-scroll" {@attach fitTable}>
							<table class="data-table">
								<thead>
									<tr>
										<th>Card</th>
										<th class="right">Device memory</th>
										<th>Now</th>
										{#if onpick}<th></th>{/if}
									</tr>
								</thead>
								<tbody>
									{#each m.cards as c, i (c.id)}
										<tr>
											<td data-label="Card" class="wide">
												<span class="cell">
													<a class="model" href={nodeHref(m.node.name)}>{c.model}</a>
													<span class="muted mono id" title={c.id}>{shortDeviceId(c.id)}</span>
												</span>
											</td>
											<td data-label="Device memory" class="num right">{formatBytes(c.memory_bytes)}</td>
											<td data-label="Now">
												{#if c.now === 'running' && c.order}
													<span class="status-line success"><span class="status-dot success live"></span>Running <a class="mono" href={orderHref(c.order.order)}>{imageName(c.order.image) ?? c.order.order.slice(0, 8)}</a></span>
													{#if c.order.started_at}<span class="muted since">since {formatTime(c.order.started_at)}</span>{/if}
												{:else if c.now === 'starting' && c.order}
													<span class="status-line warning"><span class="status-dot warning live"></span>Getting ready <a class="mono" href={orderHref(c.order.order)}>{imageName(c.order.image) ?? c.order.order.slice(0, 8)}</a></span>
												{:else if c.now === 'held'}
													<span class="status-line warning"><span class="status-dot warning"></span>Held by its owner</span>
												{:else if c.now === 'blocked'}
													<span class="status-line"><span class="status-dot"></span>{m.blocked}</span>
												{:else}
													<span class="status-line success"><span class="status-dot success"></span>Free</span>
												{/if}
											</td>
											{#if onpick}
												<td data-label="" class="action">
													{#if orderable.has(c.model) && firstOfModel(m, i)}<button type="button" class="btn-secondary order" aria-label={`Order ${c.model}`} onclick={() => onpick({ kind: 'model', id: c.model })}>Order</button>{/if}
												</td>
											{/if}
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{/if}
				</section>
			{/each}
		</div>
	{/if}
</ContentCard>

<style>
	.machines {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		margin-bottom: 6px;
	}

	.name {
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.cell {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 12rem;
		white-space: normal;
	}

	.model {
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.id,
	.since {
		font-size: 0.76rem;
	}

	.since {
		display: block;
		margin-top: 2px;
	}

	.order {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.none,
	.notice {
		font-size: 0.82rem;
	}

	.bring {
		margin-top: 10px;
	}
</style>
