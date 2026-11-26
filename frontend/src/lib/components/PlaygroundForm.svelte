<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { EarlierRun, OrderTemplate, OwnModel, RunsShort, StoredObject, TemplateArgument } from '#lib/apiTypes.js';
	import InfoToggle from '#lib/components/InfoToggle.svelte';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';
	import { formatBytes, formatDuration, formatTime, shortId } from '#lib/format.js';
	import { argsWith, cardOf, runJobOf, defaultsOf, INPUT_ROOT, inputKeyOf, inputModeOf, isStored, ownFileFault, ownKeyClash, ownKeyOf, rangeOf, sliderStep, valueFault } from '#lib/playground.js';
	import { continuing, outputKeyOf, pickedRun, resumes, runsFor, startFromHint } from '#lib/resume.js';
	import { recheckSession } from '#lib/state/session.svelte.js';
	import { previewMessage, readAgain, readExample, readFile, type Reading } from '#lib/preview.js';
	import { fetchExample, orderMessage, putInStorage, UploadError, uploadMessage } from '#lib/upload.js';

	interface Props {
		template: OrderTemplate;
		models: OwnModel[];
		stored: StoredObject[];
		runs: EarlierRun[];
		runsShort: RunsShort;
		menuUnavailable: boolean;
		path: string;
		onplaced: (order: string) => void | Promise<void>;
		onbusy: (busy: boolean) => void;
	}

	let { template, models, stored, runs, runsShort, menuUnavailable, path, onplaced, onbusy }: Props = $props();

	const gone = new AbortController();
	onMount(() => () => {
		gone.abort();
		onbusy(false);
	});

	const args = $derived(template.arguments ?? []);
	const inputs = $derived(args.filter((a) => a.type === 'input'));
	const settable = $derived(args.filter((a) => a.type !== 'input'));

	let values = $state<Record<string, string>>(untrack(() => defaultsOf(template)));
	let sources = $state<Record<string, 'example' | 'own'>>(untrack(() => Object.fromEntries((template.arguments ?? []).filter((a) => a.type === 'input').map((a) => [a.flag, a.example ? 'example' : 'own']))));
	let files = $state<Record<string, File | null>>({});
	let picked = $state('');
	const resumable = $derived(resumes(template));
	const earlier = $derived(runsFor(template, runs));
	let from = $state('');
	const continued = $derived(pickedRun(earlier, from));
	const model = $derived(cardOf(models, picked));
	let errors = $state<Record<string, string>>({});
	let refusal = $state('');
	let stage = $state('');

	const sending = $derived(stage !== '');

	let opened = $state<Record<string, 'example' | 'own' | null>>({});
	let about = $state<Record<string, boolean>>({});

	function toggleAbout(key: string) {
		about[key] = !about[key];
	}
	let exampleReads = $state<Record<string, Reading>>({});
	let ownReads = $state<Record<string, { file: File; reading: Reading }>>({});

	function readingOf(a: TemplateArgument, which: 'example' | 'own'): Reading {
		if (which === 'example') return exampleReads[a.flag] ?? null;
		const read = ownReads[a.flag];
		return read && read.file === files[a.flag] ? read.reading : null;
	}

	async function read(a: TemplateArgument, which: 'example' | 'own') {
		try {
			if (which === 'example') {
				if (!readAgain(exampleReads[a.flag]) || !a.example) return;
				exampleReads[a.flag] = null;
				const preview = await readExample(a.example, fetch, gone.signal);
				exampleReads[a.flag] = { preview };
			} else {
				const file = files[a.flag];
				if (!file || (ownReads[a.flag]?.file === file && !readAgain(ownReads[a.flag]?.reading))) return;
				ownReads[a.flag] = { file, reading: null };
				const preview = await readFile(file);
				if (ownReads[a.flag]?.file === file) ownReads[a.flag] = { file, reading: { preview } };
			}
		} catch (err) {
			if (gone.signal.aborted) return;
			if (which === 'example') exampleReads[a.flag] = { failed: previewMessage(err) };
			else if (ownReads[a.flag]?.file === files[a.flag]) ownReads[a.flag] = { file: files[a.flag]!, reading: { failed: previewMessage(err) } };
		}
	}

	function togglePreview(a: TemplateArgument, which: 'example' | 'own') {
		opened[a.flag] = opened[a.flag] === which ? null : which;
		if (opened[a.flag]) void read(a, which);
	}

	function exampleStored(a: TemplateArgument): boolean {
		const key = inputKeyOf(a.default);
		return !!a.example && !!key && isStored(stored, key, a.example.bytes);
	}

	function check(): Record<string, string> {
		const found: Record<string, string> = {};
		for (const a of settable) {
			const fault = valueFault(a, (values[a.flag] ?? '').trim());
			if (fault) found[a.flag] = fault;
		}
		for (const a of inputs) {
			if (sources[a.flag] !== 'own') continue;
			const file = files[a.flag];
			const fault = file ? ownFileFault(file) : `Choose a file for ${a.title}.`;
			if (fault) found[a.flag] = fault;
		}
		const clash = ownKeyClash(inputs.filter((a) => sources[a.flag] === 'own' && files[a.flag]).map((a) => ({ flag: a.flag, file: files[a.flag]! })));
		if (clash && !found[clash]) found[clash] = 'Another file here has the same name: rename one, so each goes to its own key.';
		if (!model) found.model = menuUnavailable ? 'Your cards could not be read just now: try again in a moment.' : 'Bring a machine on under Nodes to run this.';
		return found;
	}

	async function inputOf(a: TemplateArgument): Promise<string> {
		if (sources[a.flag] === 'example' && a.example) {
			const key = inputKeyOf(a.default);
			if (!key) throw new UploadError(`${a.title} has no key to put its example under.`);
			if (!isStored(stored, key, a.example.bytes)) {
				stage = `Downloading ${a.example.title}…`;
				const blob = await fetchExample(a.example, fetch, gone.signal);
				if (gone.signal.aborted) return key;
				stage = `Putting ${a.example.title} in your storage…`;
				await putInStorage(path, key, blob, fetch, gone.signal);
			}
			return key;
		}
		const file = files[a.flag]!;
		const key = ownKeyOf(file.name)!;
		stage = `Putting ${file.name} in your storage…`;
		await putInStorage(path, key, file, fetch, gone.signal);
		return key;
	}

	async function place() {
		if (sending) return;
		refusal = '';
		errors = check();
		if (Object.keys(errors).length > 0) return;
		const chosen: Record<string, string> = Object.fromEntries(settable.map((a) => [a.flag, (values[a.flag] ?? '').trim()]));
		const keys: string[] = [];
		let ordering = false;
		onbusy(true);
		try {
			for (const a of inputs) {
				const key = await inputOf(a);
				if (gone.signal.aborted) return;
				chosen[a.flag] = `${INPUT_ROOT}${key}`;
				if (!keys.includes(key)) keys.push(key);
			}
			if (gone.signal.aborted) return;
			const order = continuing(template, continued, argsWith(template, chosen), keys);
			ordering = true;
			stage = 'Placing the order…';
			const placed = await postOwn<{ correlationId: string | null }>(path, runJobOf(template, model, order.args, order.keys));
			if (!placed.correlationId) throw new UploadError('The order was placed, but its id did not come back: find it on the overview.');
			stage = 'Opening the order…';
			try {
				await onplaced(placed.correlationId);
			} catch {
				throw new UploadError('The order was placed, but its page did not open: find it on the overview.');
			}
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			if (!gone.signal.aborted) refusal = ordering ? orderMessage(err) : uploadMessage(err);
		} finally {
			stage = '';
			onbusy(false);
		}
	}
</script>

{#snippet info(key: string, title: string)}
	<InfoToggle shown={about[key] === true} controls={`about-${key}`} label={about[key] ? `Hide about ${title}` : `About ${title}`} ontoggle={() => toggleAbout(key)} />
{/snippet}

<form
	class="form"
	onsubmit={(e) => {
		e.preventDefault();
		void place();
	}}
>
	{#if resumable}
		<div class="tile field">
			<label for="start-from">Start from</label>
			<select id="start-from" disabled={sending} bind:value={from}>
				<option value="">A new run</option>
				{#each earlier as r (r.order)}
					<option value={r.order}>Order {shortId(r.order, 8)}, {formatTime(r.ended_at)}{r.outcome === 'finished' ? '' : `, ${r.outcome ?? 'ended'}`}</option>
				{/each}
			</select>
			{#if continued}
				<p class="hint">It reads that order's output, {outputKeyOf(continued)}, and carries on from its {template.resume_file}. Steps such as Training steps are the run's total, so set them past what that run reached.</p>
			{:else}
				{@const hint = startFromHint(template.resume_file ?? '', earlier.length, runsShort)}
				{#if hint}<p class="hint">{hint}</p>{/if}
			{/if}
		</div>
	{/if}

	{#if settable.length > 0}
	<div class="settings">
		{#each settable as a (a.flag)}
			{@const step = sliderStep(a)}
			{@const range = rangeOf(a)}
			<div class="tile field">
				<div class="head">
					<label for={`arg-${a.flag}`}>{a.title}</label>
					{#if a.description || range}{@render info(a.flag, a.title)}{/if}
				</div>
				{#if a.description || range}
					<div class="about" id={`about-${a.flag}`} hidden={about[a.flag] !== true}>
						{#if a.description}<p>{a.description}</p>{/if}
						{#if range}<p>{range}</p>{/if}
					</div>
				{/if}
				<div class="control">
					{#if step !== null && a.min !== null && a.max !== null}
						<div class="slide">
							<input
								type="range"
								min={a.min}
								max={a.max}
								{step}
								value={Number(values[a.flag]) || a.min}
								aria-label={a.title}
								disabled={sending}
								oninput={(e) => (values[a.flag] = (e.currentTarget as HTMLInputElement).value)}
							/>
							<input id={`arg-${a.flag}`} class="number" inputmode={inputModeOf(a)} autocomplete="off" disabled={sending} bind:value={values[a.flag]} />
						</div>
					{:else}
						<input id={`arg-${a.flag}`} inputmode={inputModeOf(a)} autocomplete="off" spellcheck="false" disabled={sending} bind:value={values[a.flag]} />
					{/if}
					{#if errors[a.flag]}<p class="error" role="alert">{errors[a.flag]}</p>{/if}
				</div>
			</div>
		{/each}
	</div>
	{/if}

	{#each inputs as a (a.flag)}
		<div class="tile">
			<fieldset>
				<legend class="head"><span>{a.title}</span>{#if a.description}{@render info(a.flag, a.title)}{/if}</legend>
				{#if a.description}<p class="about" id={`about-${a.flag}`} hidden={about[a.flag] !== true}>{a.description}</p>{/if}
				<div class="choices">
					{#if a.example}
						<label class="choice" class:on={sources[a.flag] === 'example'}>
							<input type="radio" name={`src-${a.flag}`} value="example" disabled={sending} bind:group={sources[a.flag]} />
							<span class="title">{a.example.title}</span>
							<span class="what">{exampleStored(a) ? `Already in your storage as ${inputKeyOf(a.default)}.` : `Downloaded from its source and put in your storage as ${inputKeyOf(a.default)}.`}</span>
							<button class="peek" type="button" aria-expanded={opened[a.flag] === 'example'} onclick={() => togglePreview(a, 'example')}>Preview</button>
						</label>
					{/if}
					<label class="choice" class:on={sources[a.flag] === 'own'}>
						<input type="radio" name={`src-${a.flag}`} value="own" disabled={sending} bind:group={sources[a.flag]} />
						<span class="title">A file of yours</span>
						<span class="what">Put in your storage under playground/, up to 1 GiB.</span>
						{#if files[a.flag]}<button class="peek" type="button" aria-expanded={opened[a.flag] === 'own'} onclick={() => togglePreview(a, 'own')}>Preview</button>{/if}
					</label>
				</div>
				{#if opened[a.flag] === 'example' || (opened[a.flag] === 'own' && files[a.flag])}
					{@const reading = readingOf(a, opened[a.flag]!)}
					<div class="preview">
						{#if reading === null}
							<p class="hint">Reading…</p>
						{:else if 'failed' in reading}
							<p class="error">{reading.failed}</p>
						{:else}
							<p class="hint">{reading.preview.header}</p>
							{#if reading.preview.kind === 'rows'}
								{#each reading.preview.rows as row, i (i)}
									<div class="row">
										{#if row.line}<p class="line">{row.line}</p>{/if}
										{#each row.blocks as b (b.key)}
											<span class="key">{b.key}</span>
											<pre>{b.value}</pre>
										{/each}
									</div>
								{/each}
							{:else}
								<pre>{reading.preview.text}</pre>
							{/if}
						{/if}
					</div>
				{/if}
				{#if sources[a.flag] === 'own'}
					<input
						class="file"
						type="file"
						aria-label={`${a.title}: a file of yours`}
						disabled={sending}
						onchange={(e) => {
							files[a.flag] = (e.currentTarget as HTMLInputElement).files?.[0] ?? null;
							errors = { ...errors, [a.flag]: '' };
							if (opened[a.flag] === 'own') void read(a, 'own');
						}}
					/>
					{#if files[a.flag]}<p class="hint">{files[a.flag]!.name} · {formatBytes(files[a.flag]!.size)}</p>{/if}
				{/if}
				{#if errors[a.flag]}<p class="error" role="alert">{errors[a.flag]}</p>{/if}
			</fieldset>
		</div>
	{/each}

	<div class="tile">
		<fieldset>
			<legend class="head"><span>Run it on</span>{#if models.length > 0}{@render info('run-on', 'Run it on')}{/if}</legend>
			{#if models.length > 0}<p class="about" id="about-run-on" hidden={about['run-on'] !== true}>Whoever runs that machine can read the files it reads and what it writes, as on any node.</p>{/if}
			{#if models.length === 0 && menuUnavailable}
				<p class="what">Your cards could not be read just now: they show again on the next reading of this page.</p>
			{:else if models.length === 0}
				<p class="what">No machine of yours is on yet: bring one on under Nodes, and its cards show here.</p>
			{:else}
				<div class="chips">
					{#each models as m (m.model)}
						<label class="pill" class:on={model === m.model}>
							<input type="radio" name="model" value={m.model} checked={model === m.model} disabled={sending} onchange={() => (picked = m.model)} />
							{m.model} <span class="muted">· {formatBytes(m.memory_bytes)} · {m.devices_free} of {m.devices} free</span>
						</label>
					{/each}
				</div>
			{/if}
			{#if errors.model}<p class="error" role="alert">{errors.model}</p>{/if}
		</fieldset>
	</div>

	{#if refusal}<p class="error" role="alert">{refusal}</p>{/if}

	<div class="foot">
		<span class="cost">{stage || `No price: it runs on your own machines, and stops after ${formatDuration(template.deadline_seconds)} at most.`}</span>
		<button class="btn-primary" type="submit" disabled={sending || models.length === 0}>{sending ? 'Working…' : 'Train'}</button>
	</div>
</form>

<style>
	.form {
		container: playground / inline-size;
		display: grid;
		gap: 12px;
		padding: 12px;
	}

	.settings {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}

	.tile {
		display: flex;
		flex-direction: column;
		min-width: 0;
		padding: 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
	}

	.head {
		display: flex;
		align-items: center;
		gap: 6px;
		width: 100%;
		margin-bottom: 6px;
	}

	.head label {
		margin-bottom: 0;
	}

	.about {
		margin: 0 0 8px;
		font-size: 0.8rem;
		line-height: 1.4;
		color: var(--color-text-lo);
	}

	.about p {
		margin: 0 0 4px;
	}

	.about[hidden] {
		display: none;
	}

	.control {
		margin-top: auto;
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
		margin-bottom: 4px;
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.field {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.what {
		margin: 0 0 8px;
		font-size: 0.8rem;
		line-height: 1.4;
		color: var(--color-text-lo);
	}

	.choice .what {
		margin: 0;
	}

	.slide {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.slide input[type='range'] {
		flex: 1;
		min-width: 0;
		accent-color: var(--color-success);
	}

	.field input:not([type='range']),
	.field select {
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

	.field input.number {
		width: 7rem;
		flex: none;
		font-family: var(--font-mono);
	}

	.file {
		margin-top: 10px;
		max-width: 100%;
		font-size: 0.85rem;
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

	.peek {
		justify-self: start;
		margin-top: 4px;
		padding: 0;
		border: 0;
		background: none;
		font-size: 0.8rem;
		color: var(--color-success);
		cursor: pointer;
	}

	.peek:hover {
		text-decoration: underline;
	}

	.preview {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
		max-height: 24rem;
		margin-top: 8px;
		padding: 10px;
		overflow-y: auto;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
	}

	.preview .hint {
		margin: 0;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 4px;
		min-width: 0;
		padding: 8px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
	}

	.line {
		margin: 0;
		font-family: var(--font-mono);
		font-size: 0.76rem;
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	.key {
		font-size: 0.72rem;
		color: var(--color-text-lo);
	}

	.preview pre {
		min-width: 0;
		margin: 0;
		overflow-x: auto;
		font-family: var(--font-mono);
		font-size: 0.76rem;
		line-height: 1.4;
		color: var(--color-text-hi);
	}

	.title {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--color-text-hi);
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
		overflow-wrap: anywhere;
	}

	.hint {
		margin: 4px 0 0;
		font-size: 0.76rem;
		color: var(--color-text-lo);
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

	.cost {
		font-size: 0.85rem;
		color: var(--color-text-med);
	}

	@container playground (min-width: 560px) {
		.settings {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@container playground (min-width: 900px) {
		.settings {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@media (min-width: 641px) {
		.form {
			padding: 16px;
		}

		.choices {
			grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		}

		.field input:not([type='range']),
		.field select {
			font-size: 0.9rem;
		}
	}
</style>
