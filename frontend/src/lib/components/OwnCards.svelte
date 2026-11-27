<script lang="ts">
	import type { OwnModel } from '#lib/apiTypes.js';
	import type { OrderPick } from '#lib/catalogue.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatBytes, formatCompute } from '#lib/format.js';
	import { cardNow, ownRoom } from '#lib/menu.js';

	let { models, onpick, machinesOf, nodeHref }: { models: OwnModel[]; onpick?: (pick: OrderPick) => void; machinesOf?: (model: string) => string[]; nodeHref?: (node: string) => string } = $props();
</script>

<div class="table-scroll" {@attach fitTable}>
	<table class="data-table">
		<thead>
			<tr>
				<th>Card</th>
				<th class="right">Device memory</th>
				<th>Compute</th>
				<th class="right">Disk</th>
				<th>Free now</th>
				{#if onpick}<th></th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each models as m (m.model)}
				{@const now = cardNow(ownRoom(m))}
				{@const orderable = onpick !== undefined && now !== 'not-offered'}
				{@const machines = nodeHref ? (machinesOf?.(m.model) ?? []) : []}
				<tr class:unavailable={now === 'not-offered'}>
					<td data-label="Card" class="wide">
						<span class="cell">
							<span class="name">{m.model}</span>
							{#if machines.length > 0 && nodeHref}
								<span class="muted desc">On {#each machines as name, i (name)}{#if i > 0}, {/if}<a class="machine" href={nodeHref(name)}>{name}</a>{/each}, at no price.</span>
							{:else}
								<span class="muted desc">On your own machines, at no price.</span>
							{/if}
						</span>
					</td>
					<td data-label="Device memory" class="num right">{formatBytes(m.memory_bytes)}</td>
					<td data-label="Compute">{formatCompute(m.compute)}</td>
					<td data-label="Disk" class="num right">{m.disk_bytes ? formatBytes(m.disk_bytes) : '—'}</td>
					<td data-label="Free now">
						{#if now === 'now'}
							<span class="status-line success"><span class="status-dot success live"></span>{m.devices_free} of {m.devices} free</span>
						{:else if now === 'queue'}
							<span class="status-line warning"><span class="status-dot warning"></span>0 of {m.devices} free, queues</span>
						{:else}
							<span class="status-line"><span class="status-dot"></span>No machine up</span>
						{/if}
					</td>
					{#if onpick}
						<td data-label="" class="action">
							{#if orderable}<button type="button" class="btn-secondary order" aria-label={`Order ${m.model}`} onclick={() => onpick({ kind: 'model', id: m.model })}>Order</button>{/if}
						</td>
					{/if}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.order {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.cell {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 14rem;
		white-space: normal;
	}

	.name {
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.desc {
		font-size: 0.76rem;
		max-width: 340px;
	}

	.machine {
		color: var(--color-text-hi);
		font-family: var(--font-mono);
	}

	.unavailable {
		opacity: 0.6;
	}
</style>
