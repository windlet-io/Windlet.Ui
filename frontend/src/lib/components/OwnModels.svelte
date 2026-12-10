<script lang="ts">
	import { onMount } from 'svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import { formatDate, formatMetric, formatNumber, shortId } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { argsLine, imageName } from '#lib/orderRows.js';
	import { evalName, modelName, type OwnModel, type OwnModels, scoreOf } from '#lib/ownModels.js';

	interface Props {
		accountId: string;
	}

	let { accountId }: Props = $props();

	const res = new OwnResource<OwnModels>();
	const path = $derived(accountHref(accountId, 'playground/own-models'));

	onMount(() => {
		void res.load(() => path);
		return () => res.dispose();
	});

	res.rereadOnRunEdges();

	const models = $derived(res.data?.models ?? []);
	const bases = $derived(res.data?.bases ?? []);
	const evals = $derived(res.data?.evals ?? []);
	const lowest = (data: string) => Math.min(...models.map((m) => scoreOf(m, data) ?? Infinity), ...bases.map((b) => b.scores[data] ?? Infinity));
	const titleOf = (m: OwnModel) => `${modelName(m)} · ${shortId(m.order)}`;
</script>

{#if res.loading || res.error || res.anonymous || models.length > 0}
	<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(() => path)} signInBody="Sign in to see your team's models." />
{/if}

{#if models.length > 0}
	<ContentCard title="Your team's models" subtitle="What your own images trained, a PEFT adapter each (adapter_config.json in its output), with the runs that measured or continued it. val_loss: lower is better, compared only on the same data." info>
		{#if evals.length > 0}
			<div class="table-scroll">
				<table class="data-table scores">
					<caption>val_loss each model scored, by the data it was measured on; Base is its image's model before any training</caption>
					<thead>
						<tr>
							<th scope="col">Model</th>
							{#each evals as data (data)}<th scope="col" class="right">{evalName(data)}</th>{/each}
						</tr>
					</thead>
					<tbody>
						{#each models as m (m.order)}
							<tr>
								<th scope="row" data-label="Model"><a href={accountHref(accountId, `orders/${m.order}`)} title={m.image ?? ''}>{titleOf(m)}</a></th>
								{#each evals as data (data)}
									{@const score = scoreOf(m, data)}
									<td data-label={evalName(data)} class="right mono" class:best={score !== null && score === lowest(data)}>{score === null ? '—' : formatMetric(score)}</td>
								{/each}
							</tr>
						{/each}
						{#each bases as b (b.image)}
							<tr class="base">
								<th scope="row" data-label="Model" title={b.image}>Base · {imageName(b.image) ?? b.image}</th>
								{#each evals as data (data)}
									{@const score = b.scores[data] ?? null}
									<td data-label={evalName(data)} class="right mono" class:best={score !== null && score === lowest(data)}>{score === null ? '—' : formatMetric(score)}</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
		<ul class="models">
			{#each models as m (m.order)}
				{@const sent = argsLine(m.args)}
				<li class="model">
					<a class="title" href={accountHref(accountId, `orders/${m.order}`)}>{titleOf(m)}</a>
					{#if m.data && m.image}<span class="mono muted image" title={m.image}>{imageName(m.image)}</span>{/if}
					{#if sent}<span class="mono muted args" title={m.args.join(' ')}>{sent}</span>{/if}
					<span class="muted">Trained by order {shortId(m.order)}{m.stored_at ? `, ${formatDate(m.stored_at)}` : ''} · {m.best ? `val_loss lowest ${formatMetric(m.best.value)} at step ${formatNumber(m.best.step, 0)}` : 'no training lines kept'}</span>
					{#if m.readers.length > 0}
						<ul class="readers">
							{#each m.readers as r (r.order)}
								<li>
									<a class="mono" href={accountHref(accountId, `orders/${r.order}`)}>{shortId(r.order)}</a>
									{r.measured ? 'measured it' : r.continued ? 'continued from it' : 'read it'}{r.data ? ` on ${evalName(r.data)}` : ''}{r.best === null ? '' : ` · val_loss ${formatMetric(r.best)}`}
								</li>
							{/each}
						</ul>
					{:else}
						<span class="muted">No run has read it yet.</span>
					{/if}
				</li>
			{/each}
		</ul>
		{#if res.data?.incomplete}<p class="muted note">Only the newest are listed here; your agent reads the rest with get-storage and get-training-runs.</p>{/if}
	</ContentCard>
{/if}

<style>
	.scores caption {
		caption-side: top;
		text-align: left;
		padding: 12px 12px 4px;
		font-size: 0.8rem;
		color: var(--color-text-med);
	}

	.scores tbody th {
		text-transform: none;
		letter-spacing: normal;
		font-size: 0.82rem;
		white-space: normal;
		background: none;
		color: var(--color-text-hi);
	}

	.scores thead th {
		white-space: normal;
		overflow-wrap: anywhere;
	}

	.scores .base th {
		color: var(--color-text-med);
		font-style: italic;
	}

	.image {
		font-size: 0.75rem;
		overflow-wrap: anywhere;
	}

	.scores .best {
		font-weight: 700;
		color: var(--color-success);
	}

	.models {
		list-style: none;
		margin: 0;
		padding: 12px;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
	}

	.model {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 10px 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card, 8px);
		font-size: 0.85rem;
		min-width: 0;
	}

	.title {
		font-weight: 600;
	}

	a:hover {
		text-decoration: underline;
	}

	.args {
		font-size: 0.78rem;
		overflow-wrap: anywhere;
	}

	.readers {
		list-style: none;
		margin: 4px 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: 0.8rem;
		color: var(--color-text-med);
	}

	.note {
		padding: 0 12px 12px;
		font-size: 0.8rem;
	}

	@media (min-width: 641px) {
		.models {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
