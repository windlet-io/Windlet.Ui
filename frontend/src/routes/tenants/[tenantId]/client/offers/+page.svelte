<script lang="ts">
	import { onMount } from 'svelte';
	import type { ClientOffers } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MockAction from '#lib/components/MockAction.svelte';
	import { formatBytes, formatCompute, formatPercent, formatPrice } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { perHour } from '#lib/numbers.js';

	const res = new OwnResource<ClientOffers>();

	onMount(() => {
		void res.load();
	});

	const hint = (cloud: string, size: string) =>
		JSON.stringify({ cloud, size, image: '<your image>', deadline_seconds: 3600 }, null, 0);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see the sizes Windlet sells and order through your agent." />

{#if res.data}
	<div class="page">
		<div class="code-block">
			<div class="code-block-header"><span>How your agent orders</span><span class="chip neutral">run-job</span></div>
			<pre>{`Read the menu with get-menu, then send run-job naming a size instead of hardware:
${hint(res.data.menus[0]?.cloud ?? 'windlet', res.data.menus[0]?.sizes[0]?.name ?? 'small')}
It is placed on a device that meets the size and billed by the second from JobStarted.`}</pre>
		</div>

		{#if res.data.menus.length === 0}
			<div class="panel"><EmptyState title="No menu yet" description="Windlet has not published any sizes." /></div>
		{/if}

		{#each res.data.menus as menu (menu.cloud)}
			<ContentCard title={`Sizes · cloud ${menu.cloud}`} subtitle="Floors a device must meet; the hardware behind a size is never named" badge={menu.currency ?? 'no menu'}>
				{#if menu.sizes.length === 0 || !menu.currency}
					<EmptyState title="No sizes on this cloud" />
				{:else}
					<div class="table-scroll">
						<table class="data-table">
							<thead>
								<tr>
									<th>Size</th>
									<th class="right">Device memory</th>
									<th>Compute</th>
									<th class="right">Host memory</th>
									<th class="right">Disk</th>
									<th class="right">Share</th>
									<th class="right">Per second</th>
									<th class="right">Per hour</th>
									<th>Offered</th>
									<th>Now</th>
									<th></th>
								</tr>
							</thead>
							<tbody>
								{#each menu.sizes as s (s.name)}
									<tr class:unavailable={!s.offered}>
										<td data-label="Size" class="wide">
											<span class="size">
												<span class="mono name">{s.name}</span>
												{#if s.description}<span class="muted desc">{s.description}</span>{/if}
											</span>
										</td>
										<td data-label="Device memory" class="num right">≥ {formatBytes(s.memory_bytes)}</td>
										<td data-label="Compute">{formatCompute(s.compute, true)}</td>
										<td data-label="Host memory" class="num right">{s.host_memory_bytes ? `≥ ${formatBytes(s.host_memory_bytes)}` : '—'}</td>
										<td data-label="Disk" class="num right">{s.disk_bytes ? formatBytes(s.disk_bytes) : '—'}</td>
										<td data-label="Share" class="num right">{s.share === 1 ? 'whole' : formatPercent(s.share)}</td>
										<td data-label="Per second" class="num right">{formatPrice(s.price_per_second, menu.currency)}</td>
										<td data-label="Per hour" class="num right">{formatPrice(perHour(s.price_per_second), menu.currency)}</td>
										<td data-label="Offered">
											{#if s.offered}<span class="status-line success"><span class="status-dot success"></span>Yes</span>{:else}<span class="status-line"><span class="status-dot"></span>No</span>{/if}
										</td>
										<td data-label="Available now">
											{#if s.available_now}<span class="status-line success"><span class="status-dot success live"></span>Now</span>{:else if s.offered}<span class="status-line warning"><span class="status-dot warning"></span>Queue</span>{:else}<span class="muted">—</span>{/if}
										</td>
										<td data-label="" class="action">
											<MockAction label="Order" command={`run-job with size ${s.name}`} />
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</ContentCard>
		{/each}
	</div>
{/if}

<style>
	.size {
		display: flex;
		flex-direction: column;
		gap: 2px;
		white-space: normal;
	}

	.name {
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.desc {
		font-size: 0.76rem;
		max-width: 320px;
	}

	.unavailable {
		opacity: 0.6;
	}

	.action :global(.mock-action) {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.code-block pre {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
