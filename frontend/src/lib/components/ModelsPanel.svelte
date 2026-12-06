<script lang="ts">
	import { onMount, tick } from 'svelte';
	import type { Models, StoredModel } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import RenameText from '#lib/components/RenameText.svelte';
	import ScoreScale from '#lib/components/ScoreScale.svelte';
	import SettingGrid from '#lib/components/SettingGrid.svelte';
	import SettingTile from '#lib/components/SettingTile.svelte';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { formatBytes, formatClock, formatDate, formatDuration, shortId } from '#lib/format.js';
	import { endsOf } from '#lib/liveFold.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { argsOf, byScore, CHAT_CONTENT_MAX, CHAT_DEFAULTS, CHAT_TEMPERATURE_MAX, type ChatMessage, endedUnasked, evalKeysOf, fileOf, heldOutOf, historyToSend, holdsLoad, holdsScore, isShare, measureOf, MODEL_NAME_MAX, rankOf, percentOf, placedEnded, placedOver, type Scale, scaleOf, scoreArgs, scoreOn, scorerFor, shareOf } from '#lib/models.js';
	import { accountHref } from '#lib/navItems.js';
	import { cardOf, isStorageKey } from '#lib/playground.js';
	import { live } from '#lib/state/live.svelte.js';
	import { recheckSession } from '#lib/state/session.svelte.js';

	interface Props {
		accountId: string;
		picked?: string | null;
	}

	let { accountId, picked = null }: Props = $props();

	const LENGTH_MIN = 50;
	const LENGTH_MAX = 2000;
	const TOP_K_MAX = 100;

	const res = new OwnResource<Models>();
	const modelsPath = $derived(accountHref(accountId, 'playground/models'));
	const commandPath = $derived(accountHref(accountId, 'playground'));
	const chatPath = $derived(accountHref(accountId, 'playground/chat'));

	let busy = $state('');
	let refusal = $state('');
	let messages = $state<ChatMessage[]>([]);
	let draft = $state('');
	let thinking = $state(false);
	let chatError = $state('');
	let settings = $state({ ...CHAT_DEFAULTS });
	let chatFor = $state<string | null>(null);
	let log: HTMLDivElement | undefined = $state();
	let placed = $state<string | null>(null);
	let stopped = $state<string | null>(null);
	let unnamed = $state(false);
	let talking: AbortController | null = null;
	let evalKey = $state('');
	let percent = $state(10);
	let best = $state(false);
	let scaled = false;
	let scorePlaced = $state<string | null>(null);
	let scoreUnnamed = $state(false);

	onMount(() => {
		void res.load(() => modelsPath);
		return () => {
			talking?.abort();
			res.dispose();
		};
	});

	res.rereadOnOrderMoves(() => res.data?.loaded?.order ?? placed);
	res.rereadOnOrdersMoves(() => [...(scorePlaced ? [scorePlaced] : []), ...(res.data?.scores ?? []).filter((s) => s.phase !== 'ended' && s.order !== scorePlaced).map((s) => s.order)]);

	const loaded = $derived(res.data?.loaded ?? null);
	const ready = $derived(!!loaded?.endpoint);
	const servers = $derived(res.data?.servers ?? []);
	const cards = $derived(res.data?.menu?.own_models ?? []);
	const card = $derived(cardOf(cards, ''));
	const menuUnread = $derived(res.data?.menuUnavailable ?? false);
	const placedEnds = $derived(placedOver(placed, placed !== null && endsOf(live.facts, placed) > 0, res.data?.endedLoads ?? []));
	const starting = $derived(holdsLoad(placed, loaded?.order ?? null, placedEnds, unnamed));
	const scorers = $derived(res.data?.scorers ?? []);
	const measure = $derived(scorers[0]?.measures[0] ?? null);
	const scale = $derived<Scale | null>(isStorageKey(evalKey.trim()) && isShare(shareOf(percent)) ? { evalKey: evalKey.trim(), heldOut: shareOf(percent) } : null);
	const scoresOf = $derived((m: StoredModel) => {
		const first = measureOf(scorers, m.path);
		return scale && first ? scoreOn(res.data?.scores ?? [], m, scale, first.name) : null;
	});
	const listed = $derived(best && scorers.length > 0 ? byScore(res.data?.models ?? [], (m) => rankOf(scorers, m.path, scoresOf(m)?.value ?? null)) : (res.data?.models ?? []));
	const scoreEnded = $derived(scorePlaced !== null && endsOf(live.facts, scorePlaced) > 0);
	const scoreHeld = $derived(holdsScore(scorePlaced, !!res.data?.scores.some((s) => s.order === scorePlaced), scoreEnded, scoreUnnamed));
	const noCard = $derived(menuUnread ? 'Your machines could not be read just now.' : 'No machine here is on just now.');

	$effect(() => {
		if (unnamed && loaded) unnamed = false;
	});

	$effect(() => {
		if (scaled || !res.data || !scorers[0]) return;
		scaled = true;
		const start = scaleOf(res.data.scores, res.data.evalDefault ? { evalKey: res.data.evalDefault, heldOut: heldOutOf(scorers[0]) } : null);
		if (start) [evalKey, percent] = [start.evalKey, percentOf(start.heldOut)];
	});

	$effect(() => {
		if (scorePlaced && (scoreEnded || res.data?.scores.some((s) => s.order === scorePlaced))) scorePlaced = null;
	});

	$effect(() => {
		if (placed === null || starting) return;
		if (endedUnasked(placedEnds, loaded?.order === placed, stopped === placed)) refusal = placedEnded(shortId(placed));
		placed = null;
	});
	const until = $derived(loaded?.deadline_seconds ? new Date(Date.parse(loaded.started_at ?? loaded.queued_at) + loaded.deadline_seconds * 1000).toISOString() : null);

	$effect(() => {
		const id = loaded?.order ?? null;
		if (id !== chatFor) {
			chatFor = id;
			newConversation();
		}
	});

	function newConversation() {
		talking?.abort();
		talking = null;
		thinking = false;
		messages = [];
		chatError = '';
	}

	function serverOf(m: StoredModel) {
		return servers.find((s) => s.name === m.server) ?? null;
	}

	function failed(err: unknown, fallback: string): string {
		if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
		return err instanceof OwnFetchError && err.status < 500 ? err.message : fallback;
	}

	async function load(m: StoredModel) {
		const server = serverOf(m);
		if (!server || busy || loaded || starting || unnamed) return;
		busy = m.key + m.path;
		refusal = '';
		try {
			const accepted = await postOwn<{ correlationId: string | null }>(commandPath, {
				action: 'run-job',
				model: card,
				image: server.image,
				args: argsOf(server, fileOf(m)),
				inputs: [m.key],
				deadlineSeconds: server.deadline_seconds,
				port: server.port,
				diskBytes: server.disk_bytes
			});
			placed = accepted.correlationId;
			unnamed = !accepted.correlationId;
			await res.refresh();
			if (!accepted.correlationId && !res.data?.loaded) refusal = 'The model is loading, but its order did not say its id: reload this page before loading another.';
		} catch (err) {
			refusal = failed(err, 'The model may be loading: reload this page before loading it again.');
		} finally {
			busy = '';
		}
	}

	async function score(m: StoredModel) {
		const scorer = scorerFor(scorers, m.path);
		if (!scorer || !scale || busy || !card) return;
		busy = `score ${m.key}${m.path}`;
		refusal = '';
		try {
			const accepted = await postOwn<{ correlationId: string | null }>(commandPath, {
				action: 'run-job',
				model: card,
				image: scorer.image,
				args: scoreArgs(scorer, fileOf(m), scale),
				inputs: [...new Set([m.key, scale.evalKey])],
				deadlineSeconds: scorer.deadline_seconds,
				port: null,
				diskBytes: scorer.disk_bytes
			});
			scorePlaced = accepted.correlationId;
			scoreUnnamed = !accepted.correlationId;
			await res.refresh();
			if (scoreUnnamed) refusal = 'The score is placed, but its order did not say its id: reload this page before scoring another.';
		} catch (err) {
			refusal = failed(err, 'The score may be running: reload this page before scoring it again.');
		} finally {
			busy = '';
		}
	}

	async function rename(m: StoredModel, name: string): Promise<string | null> {
		try {
			await postOwn(commandPath, { action: 'name-model', order: m.order, path: m.path, name });
			await res.refresh();
			return null;
		} catch (err) {
			return failed(err, 'The name was not saved. Try again.');
		}
	}

	async function readPlaced() {
		await res.refresh();
		if (stopped !== null && stopped === placed && !res.data?.loaded) placed = null;
	}

	async function unload() {
		const order = loaded?.order ?? placed;
		if (!order || busy) return;
		busy = 'unload';
		refusal = '';
		try {
			await postOwn(commandPath, { action: 'stop-job', order });
			stopped = order;
			await res.refresh();
		} catch (err) {
			refusal = failed(err, 'It may be unloading: reload this page in a moment.');
		} finally {
			busy = '';
		}
	}

	async function send() {
		const text = draft.trim();
		if (!loaded || !ready || thinking || !text) return;
		const order = loaded.order;
		const asked: ChatMessage[] = [...messages, { role: 'user', content: text }];
		const mine = new AbortController();
		talking = mine;
		messages = asked;
		draft = '';
		chatError = '';
		thinking = true;
		await scrollDown();
		try {
			const { content } = await postOwn<{ content: string }>(chatPath, { order, messages: historyToSend(asked), ...settings }, false, mine.signal);
			if (talking === mine) messages = [...asked, { role: 'assistant', content }];
		} catch (err) {
			if (talking === mine) {
				chatError = failed(err, 'The model did not answer. Try again.');
				messages = asked.slice(0, -1);
				draft = text;
			}
		} finally {
			if (talking === mine) {
				talking = null;
				thinking = false;
				await scrollDown();
			}
		}
	}

	async function scrollDown() {
		await tick();
		log?.scrollTo({ top: log.scrollHeight });
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
			e.preventDefault();
			void send();
		}
	}
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(() => modelsPath)} signInBody="Sign in to load your models." />

{#if res.data}
	{#if loaded}
		<ContentCard title={ready ? 'Loaded model' : 'Loading the model…'} subtitle={ready ? `It holds one of your cards until you unload it${until ? ` or ${formatClock(until)}` : ''}.` : 'Its machine is starting it: the first load on a machine downloads its image, which takes a few minutes.'}>
			<div class="loaded">
				{#if ready}
					<div class="chat" bind:this={log} aria-live="polite">
						{#if messages.length === 0}<p class="hint">Each message is sent with the conversation before it; the model decides what it reads.</p>{/if}
						{#each messages as m, i (i)}
							<div class="bubble" class:mine={m.role === 'user'}>{m.content}</div>
						{/each}
						{#if thinking}<div class="bubble thinking">…</div>{/if}
					</div>
					<form
						class="ask"
						onsubmit={(e) => {
							e.preventDefault();
							void send();
						}}
					>
						<textarea rows="3" placeholder="Ask your model…" maxlength={CHAT_CONTENT_MAX} bind:value={draft} onkeydown={onKey} disabled={thinking} aria-label="Your message"></textarea>
						<button class="btn-primary" type="submit" disabled={thinking || !draft.trim()}>Send</button>
					</form>
					{#if messages.length > 0}<p class="hint"><button class="link" type="button" onclick={newConversation}>New conversation</button></p>{/if}
					{#if chatError}<p class="error" role="alert">{chatError}</p>{/if}
					<SettingGrid>
						<SettingTile title="Length" target="chat-length" about={['How much it writes at most, in tokens: characters for a character-level model.', `${LENGTH_MIN} to ${LENGTH_MAX}, ${CHAT_DEFAULTS.max_tokens} to start`]}>
							{#snippet side()}{settings.max_tokens}{/snippet}
							<input id="chat-length" type="range" min={LENGTH_MIN} max={LENGTH_MAX} step={LENGTH_MIN} bind:value={settings.max_tokens} />
						</SettingTile>
						<SettingTile title="Temperature" target="chat-temperature" about={['Lower is safer and repeats itself; higher is wilder. At 0 it always picks its likeliest next token.', `0 to ${CHAT_TEMPERATURE_MAX}, ${CHAT_DEFAULTS.temperature} to start`]}>
							{#snippet side()}{settings.temperature.toFixed(1)}{/snippet}
							<input id="chat-temperature" type="range" min="0" max={CHAT_TEMPERATURE_MAX} step="0.1" bind:value={settings.temperature} />
						</SettingTile>
						<SettingTile title="Top-k" target="chat-top-k" about={['How many of its likeliest next tokens it picks among. At 1 the same message always gets the same answer.', `1 to ${TOP_K_MAX}, ${CHAT_DEFAULTS.top_k} to start`]}>
							{#snippet side()}{settings.top_k}{/snippet}
							<input id="chat-top-k" type="range" min="1" max={TOP_K_MAX} step="1" bind:value={settings.top_k} />
						</SettingTile>
					</SettingGrid>
				{:else}
					<p class="hint">Started {formatClock(loaded.queued_at)} · {loaded.phase === 'pulling' ? 'downloading its image' : loaded.phase === 'queued' ? 'waiting for your card' : 'starting'}</p>
				{/if}
				<div class="foot">
					<span class="hint">Order <a href={accountHref(accountId, `orders/${loaded.order}`)}>{shortId(loaded.order)}</a>{loaded.deadline_seconds ? ` · stops after ${formatDuration(loaded.deadline_seconds)} at most` : ''}</span>
					<button class="btn-secondary" type="button" disabled={busy !== ''} onclick={unload}>{busy === 'unload' ? 'Unloading…' : 'Unload'}</button>
				</div>
			</div>
		</ContentCard>
	{/if}

	{#if starting && !loaded && placed}
		<ContentCard title="Loading the model…" subtitle="Its order is placed and shows here as soon as the platform has it.">
			<div class="foot placed">
				<span class="hint">Order <a href={accountHref(accountId, `orders/${placed}`)}>{shortId(placed ?? '')}</a> · <button class="link" type="button" onclick={readPlaced}>Read again</button></span>
				<button class="btn-secondary" type="button" disabled={busy !== '' || stopped === placed} onclick={unload}>{busy === 'unload' || stopped === placed ? 'Stopping…' : 'Stop'}</button>
			</div>
		</ContentCard>
	{/if}

	{#if refusal}<p class="error" role="alert">{refusal}</p>{/if}

	<ContentCard title="Your models" subtitle="Models your orders trained, and model files you put in your storage. Load one to talk to it; one is loaded at a time." info>
		{#if servers.length === 0}
			<EmptyState title="Nothing can load a model yet" description="Windlet lists no model server just now." />
		{:else if res.data.models.length === 0 && res.data.incomplete}
			<EmptyState title="Your models could not all be read" description="Some of what your orders left could not be read just now, so a model you trained may be missing here." />
			<p class="hint"><button class="btn-secondary" type="button" onclick={() => res.refresh()}>Read again</button></p>
		{:else if res.data.models.length === 0}
			<EmptyState title="No model yet" description={`Train one under Train: what it leaves in /output as ${servers.map((s) => s.loads).join(' or ')} shows here.`} />
		{:else}
			{#if measure && scorers.length > 0}
				<ScoreScale bind:evalKey bind:percent bind:best known={evalKeysOf(res.data.scores)} measure={scorers.length === 1 ? measure.title : 'score'} about={`${scorers.length === 1 ? measure.description : "Each model is scored by its own scorer, and ranked by that scorer's score among the models it scores."} ${scale ? '' : 'Name a file of your storage and a share above 0 and up to 100% to score on.'}`.trim()} />
				{#if res.data.scoresUnavailable}<p class="hint pad">Scores could not be read just now. <button class="link" type="button" onclick={() => res.refresh()}>Read again</button></p>{/if}
			{/if}
			<ul class="models">
				{#each listed as m (m.key + m.path)}
					{@const scored = scoresOf(m)}
					{@const scorer = scorerFor(scorers, m.path)}
					{@const first = scorer?.measures[0] ?? null}
					<li class="model" class:picked={m.order !== null && m.order === picked}>
						<div class="about">
							<span class="title">{m.name}</span>
							<span class="what">{serverOf(m)?.title ?? m.server} · {formatBytes(m.bytes)}</span>
							<span class="what">
								{#if m.order}Trained by order <a href={accountHref(accountId, `orders/${m.order}`)}>{shortId(m.order)}</a>{m.at ? `, ${formatDate(m.at)} ${formatClock(m.at)}` : ''} · {m.path}{:else}Uploaded as {m.key}{m.at ? `, ${formatDate(m.at)}` : ''}{/if}
							</span>
							{#if scorer && first && scored}
								<span class="what score">
									{#if scored.running}Scoring… order <a href={accountHref(accountId, `orders/${scored.running}`)}>{shortId(scored.running)}</a>{:else if scored.value !== null}<strong>{scored.value.toFixed(3)}</strong> {first.title.toLowerCase()}{scored.at ? `, scored ${formatDate(scored.at)}` : ''}{:else if scored.failed}Its last score failed: order <a href={accountHref(accountId, `orders/${scored.failed}`)}>{shortId(scored.failed)}</a> says why{:else}Not scored on this file yet{/if}
								</span>
							{/if}
							{#if m.order}<RenameText label={`Rename ${m.name}`} value={m.named === 'own' ? m.name : ''} placeholder={m.named === 'own' ? '' : m.name} max={MODEL_NAME_MAX} hint="Leave it empty for the name made from its order." save={(name) => rename(m, name)} />{/if}
						</div>
						{#if scorer}<button class="btn-secondary" type="button" disabled={busy !== '' || !!loaded || starting || !card || !scale || !!scored?.running || scoreHeld} title={loaded || starting ? 'Unload the loaded model first.' : !card ? noCard : !scale ? 'Name the file to score on first.' : scoreUnnamed ? 'Reload this page before scoring another.' : scoreHeld ? 'A score is being placed: it shows here in a moment.' : undefined} onclick={() => score(m)}>{busy === `score ${m.key}${m.path}` ? 'Scoring…' : 'Score'}</button>{/if}
						<button class="btn-primary" type="button" disabled={busy !== '' || !!loaded || starting || !card} title={loaded || starting ? 'Unload the loaded model first.' : !card ? noCard : undefined} onclick={() => load(m)}>{busy === m.key + m.path ? 'Loading…' : 'Load model'}</button>
					</li>
				{/each}
			</ul>
			{#if res.data.incomplete}<p class="hint">Not every model may be listed: some could not be read just now, or there are more than this list holds. <button class="link" type="button" onclick={() => res.refresh()}>Read again</button></p>{/if}
			{#if loaded || starting}<p class="hint">Unload the loaded model first to load another.</p>{:else if !card && menuUnread}<p class="hint">Your machines could not be read just now, so nothing can be loaded yet. <button class="link" type="button" onclick={() => res.refresh()}>Read again</button></p>{:else if !card}<p class="hint">No machine here is on just now: bring one on, or back on, from Cards.</p>{:else}<p class="hint">It runs on the {card} here, which whoever runs that machine can read as on any node.</p>{/if}
		{/if}
	</ContentCard>
{/if}

<style>
	.placed {
		padding: 12px;
	}

	.loaded {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		padding: 12px;
	}

	.chat {
		display: flex;
		flex-direction: column;
		gap: 8px;
		max-height: 28rem;
		min-height: 6rem;
		overflow-y: auto;
		padding: 10px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
	}

	.bubble {
		max-width: 85%;
		align-self: flex-start;
		padding: 8px 12px;
		border-radius: 12px;
		background: var(--color-surface-subtle);
		color: var(--color-text-hi);
		font-size: 0.9rem;
		line-height: 1.45;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.bubble.mine {
		align-self: flex-end;
		background: var(--color-surface-tint);
		border: 1px solid var(--color-success);
	}

	.bubble.thinking {
		color: var(--color-text-lo);
	}

	.ask {
		display: flex;
		gap: 8px;
		align-items: flex-end;
	}

	.ask textarea {
		flex: 1;
		min-width: 0;
		box-sizing: border-box;
		font: inherit;
		font-size: 16px;
		padding: 9px 12px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
		resize: vertical;
	}

	input[type='range'] {
		width: 100%;
		accent-color: var(--color-success);
	}

	.what,
	.hint {
		margin: 0;
		font-size: 0.8rem;
		line-height: 1.4;
		color: var(--color-text-lo);
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
		justify-content: space-between;
	}

	.error {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	.models {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
		margin: 0;
		padding: 12px;
		list-style: none;
	}

	.model {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 12px;
		align-items: center;
		justify-content: space-between;
		padding: 10px 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
	}

	.model.picked {
		border-color: var(--color-success);
		background: var(--color-surface-tint);
	}

	.about {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		flex: 1 1 14rem;
	}

	.pad {
		padding: 0 12px;
	}

	.score strong {
		color: var(--color-text-hi);
	}

	.title {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.about .what {
		overflow-wrap: anywhere;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		color: var(--color-success);
		cursor: pointer;
	}

	.link:hover {
		text-decoration: underline;
	}

	.hint:has(> .btn-secondary) {
		padding: 0 12px 12px;
	}

	.models ~ .hint {
		padding: 0 12px 12px;
	}
</style>
