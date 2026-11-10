<script lang="ts">
	import { untrack } from 'svelte';
	import type { Menu, OrderTemplate } from '#lib/apiTypes.js';
	import type { OrderPick, PickTarget } from '#lib/catalogue.js';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { formatBytes, formatMoney, formatPrice } from '#lib/format.js';
	import { ownRoom, quotesPrices, sizeNow, whyNoRoom } from '#lib/menu.js';
	import { perHour } from '#lib/numbers.js';
	import {
		checkMost,
		checkOwn,
		DEADLINES,
		deadlineFor,
		fieldOfRefusal,
		highestPrice,
		mostItCosts,
		mostPerSecondFor,
		readsNoFile,
		capPrices,
		refusedMost,
		runJobBody,
		splitCommand,
		templateFitsTarget,
		type OwnErrors
	} from '#lib/orderForm.js';
	import { recheckSession } from '#lib/state/session.svelte.js';

	interface Props {
		target: PickTarget;
		menu: Menu & { currency: string };
		templates: OrderTemplate[];
		path: string;
		onplaced: () => void;
		oncancel: () => void;
	}

	let { target, menu, templates, path, onplaced, oncancel }: Props = $props();

	const OWN = 'own';
	const fitting = $derived(templates.filter((t) => readsNoFile(t) && templateFitsTarget(t, target, menu.sizes)));
	const first = untrack(() => templates.find((t) => readsNoFile(t) && templateFitsTarget(t, target, menu.sizes)));
	const pick = $derived<OrderPick>(
		target.kind === 'size'
			? { kind: 'size', id: target.size.name }
			: target.kind === 'offer'
				? { kind: 'offer', id: target.offer.id }
				: target.kind === 'model'
					? { kind: 'model', id: target.model.model }
					: { kind: 'filter', id: target.filter.id }
	);
	const room = $derived(target.kind === 'size' ? target.size : target.kind === 'offer' ? target.offer : target.kind === 'model' ? { ...ownRoom(target.model), short_of: [] } : target.filter);
	const quoted = $derived(quotesPrices(menu));
	const priced = $derived(quoted && (target.kind === 'offer' || target.kind === 'filter'));

	let choice = $state(first?.name ?? OWN);
	let deadline = $state(first ? deadlineFor(first.deadline_seconds) : DEADLINES[0].seconds);
	let image = $state('');
	let command = $state('');
	let most = $state('');
	let sending = $state(false);
	let errors = $state<OwnErrors>({});
	let refusal = $state('');

	const template = $derived(fitting.find((t) => t.name === choice) ?? null);
	const own = $derived(template === null);
	const prices = $derived(capPrices(target, menu.offers ?? []));
	const mostPerSecond = $derived(priced ? mostPerSecondFor(most, prices) : null);
	const atMost = $derived(highestPrice(target, mostPerSecond));

	function choose(name: string, seconds?: number) {
		choice = name;
		errors = {};
		refusal = '';
		if (seconds) deadline = deadlineFor(seconds);
	}

	async function place() {
		if (sending) return;
		refusal = '';
		errors = { ...(own ? checkOwn(image, command) : {}), ...(priced ? checkMost(most) : {}) };
		if (Object.keys(errors).length > 0) return;
		sending = true;
		try {
			await postOwn(
				path,
				runJobBody(
					pick,
					{ image: template ? template.image : image.trim(), args: template ? template.args : (splitCommand(command) ?? []), deadlineSeconds: deadline },
					mostPerSecond
				)
			);
			onplaced();
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			const message = err instanceof OwnFetchError ? err.message : 'The order could not be sent. Check your connection and try again.';
			const field = fieldOfRefusal(message);
			const shown = field === 'most' ? (priced ? field : null) : own ? field : null;
			if (shown === 'most') errors = { most: refusedMost(message, most, prices, menu.currency) };
			else if (shown) errors = { [shown]: message };
			else refusal = message;
		} finally {
			sending = false;
		}
	}
</script>

<form
	class="picker"
	onsubmit={(e) => {
		e.preventDefault();
		void place();
	}}
>
	<div class="chosen">
		{#if target.kind === 'size'}
			<span class="mono name">{target.size.name}</span>
			<span class="muted">{formatBytes(target.size.memory_bytes)}{#if quoted} · {formatPrice(perHour(target.size.price_per_second), menu.currency)}/h{/if}</span>
		{:else if target.kind === 'model'}
			<span class="name">{target.model.model}</span>
			<span class="muted">{formatBytes(target.model.memory_bytes)} · on your own machines</span>
		{:else if target.kind === 'offer'}
			<span class="name">{target.offer.model}</span>
			<span class="muted">{formatBytes(target.offer.memory_bytes)}{#if quoted} · <span title={`${formatPrice(target.offer.price_per_second, menu.currency)}/s`}>{formatPrice(target.offer.price_per_hour, menu.currency)}/h</span>{/if}</span>
		{:else}
			<span class="mono name">{target.filter.id}</span>
			{#if quoted && target.filter.price_per_hour && target.filter.price_per_second}
				<span class="muted" title={`${formatPrice(target.filter.price_per_second.low, menu.currency)}–${formatPrice(target.filter.price_per_second.high, menu.currency)}/s`}>{formatPrice(target.filter.price_per_hour.low, menu.currency)}–{formatPrice(target.filter.price_per_hour.high, menu.currency)}/h</span>
			{/if}
		{/if}
		{#if sizeNow(room) === 'queue'}<span class="chip warning">{whyNoRoom(room.short_of) ? `Queues: ${whyNoRoom(room.short_of)}` : target.kind === 'model' ? 'Queues for a card' : 'Queues for a device'}</span>{/if}
		<button type="button" class="close" aria-label="Close without ordering" disabled={sending} onclick={oncancel}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
		</button>
	</div>

	{#if target.kind === 'filter' && quoted}
		<p class="range muted">
			It runs on the cheapest of {target.accepts.map((o) => o.model).join(', ') || 'its cards'} with a card free when it is placed, and is billed at the price of the card it runs on{#if target.filter.price_per_hour}: from {formatPrice(target.filter.price_per_hour.low, menu.currency)} to {formatPrice(target.filter.price_per_hour.high, menu.currency)} per hour{/if}.
		</p>
	{/if}

	<fieldset>
		<legend>What to run</legend>
		<div class="choices">
			{#each fitting as t (t.name)}
				<label class="choice" class:on={choice === t.name}>
					<input type="radio" name="what" value={t.name} checked={choice === t.name} onchange={() => choose(t.name, t.deadline_seconds)} />
					<span class="title">{t.title}</span>
					<span class="what">{t.description}</span>
				</label>
			{/each}
			<label class="choice" class:on={own}>
				<input type="radio" name="what" value={OWN} checked={own} onchange={() => choose(OWN)} />
				<span class="title">Your own image</span>
				<span class="what">Any image a registry serves, with its command.</span>
			</label>
		</div>
	</fieldset>

	{#if own}
		<div class="fields">
			<div class="field">
				<label for="order-image">Image</label>
				<input id="order-image" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="512" placeholder="ghcr.io/you/train:1.0" bind:value={image} />
				{#if errors.image}<p class="error" role="alert">{errors.image}</p>{/if}
			</div>
			<div class="field">
				<label for="order-command">Command</label>
				<input id="order-command" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="python train.py" bind:value={command} />
				{#if errors.command}<p class="error" role="alert">{errors.command}</p>{/if}
			</div>
		</div>
	{/if}

	<fieldset>
		<legend>Stop it after</legend>
		<div class="chips">
			{#each DEADLINES as d (d.seconds)}
				<label class="pill" class:on={deadline === d.seconds}>
					<input type="radio" name="deadline" value={d.seconds} bind:group={deadline} />
					{d.label}
				</label>
			{/each}
		</div>
	</fieldset>

	{#if priced}
		<div class="field most">
			<label for="order-most">Most per hour <span class="muted">(optional, {menu.currency})</span></label>
			<input id="order-most" inputmode="decimal" autocomplete="off" placeholder={target.kind === 'filter' && target.filter.price_per_hour ? String(target.filter.price_per_hour.high) : ''} bind:value={most} />
			<p class="hint muted">Cards dearer than this are left out; with none left, the order is refused.</p>
			{#if errors.most}<p class="error" role="alert">{errors.most}</p>{/if}
		</div>
	{/if}

	{#if refusal}<p class="error" role="alert">{refusal}</p>{/if}

	<div class="foot">
		{#if target.kind === 'model'}
			<span class="cost">No price: it runs on your own machines.</span>
		{:else if !quoted}
			<span class="cost">No price is charged.</span>
		{:else}
			<span class="cost">At most <strong>{formatMoney(mostItCosts({ price_per_second: atMost }, deadline), menu.currency)}</strong></span>
		{/if}
		<button class="btn-primary" type="submit" disabled={sending}>{sending ? 'Placing…' : 'Place order'}</button>
	</div>
</form>

<style>
	.picker {
		display: grid;
		gap: 14px;
		padding: 12px;
	}

	.chosen {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		padding-right: 36px;
		position: relative;
		font-size: 0.85rem;
	}

	.name {
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.close {
		position: absolute;
		top: -4px;
		right: -4px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		padding: 0;
		border: 0;
		border-radius: 999px;
		background: transparent;
		color: var(--color-text-med);
		cursor: pointer;
	}

	.close:hover {
		background: var(--color-surface-hover);
		color: var(--color-text-hi);
	}

	.close svg {
		width: 18px;
		height: 18px;
	}

	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend,
	.field label {
		padding: 0;
		margin-bottom: 6px;
		font-size: 0.82rem;
		color: var(--color-text-med);
	}

	.choices {
		display: grid;
		gap: 8px;
	}

	.choice {
		display: grid;
		gap: 2px;
		padding: 10px 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
		cursor: pointer;
	}

	.choice:hover,
	.pill:hover {
		background: var(--color-surface-hover);
	}

	.choice.on,
	.pill.on {
		border-color: var(--color-success);
		background: var(--color-surface-tint);
	}

	.choice:focus-within,
	.pill:focus-within {
		outline: 2px solid var(--color-success);
		outline-offset: 1px;
	}

	.choice input,
	.pill input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.title {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.what {
		font-size: 0.8rem;
		line-height: 1.4;
		color: var(--color-text-lo);
	}

	.fields {
		display: grid;
		gap: 12px;
	}

	.field {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.field input {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		font-size: 16px;
		padding: 9px 12px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.pill {
		padding: 8px 14px;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		font-size: 0.85rem;
		color: var(--color-text-hi);
		cursor: pointer;
	}

	.error {
		margin: 6px 0 0;
		font-size: 0.82rem;
		color: var(--color-danger);
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.range,
	.hint {
		margin: 0;
		font-size: 0.82rem;
		line-height: 1.4;
	}

	.hint {
		margin-top: 4px;
		font-size: 0.76rem;
	}

	.most {
		max-width: 20rem;
	}

	.cost {
		font-size: 0.85rem;
		color: var(--color-text-med);
	}

	.cost strong {
		color: var(--color-text-primary);
		font-family: var(--font-mono);
	}

	@media (min-width: 641px) {
		.picker {
			padding: 16px;
		}

		.choices {
			grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		}

		.fields {
			grid-template-columns: 1fr 1fr;
		}

		.field input {
			font-size: 0.9rem;
		}
	}
</style>
