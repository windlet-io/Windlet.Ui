<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { JobOutput, ObjectUrl, Storage } from '#lib/apiTypes.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ExpiryControl from '#lib/components/ExpiryControl.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import { fetchOwn, postOwn } from '#lib/fetchOwn.js';
	import { fitTable } from '#lib/fitTable.js';
	import { formatBytes, formatNumber, formatPercent, formatTime, shortId } from '#lib/format.js';
	import { handlePromiseError } from '#lib/handlePromiseError.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { accountHref } from '#lib/navItems.js';
	import { ownKeyOf } from '#lib/playground.js';
	import { Paging } from '#lib/state/paging.svelte.js';
	import { argsLine, argsText, imageName } from '#lib/orderRows.js';
	import { filesUnder, keptWithOutput, outputsCut, underOf, uploadFault, usedShare } from '#lib/storage.js';
	import { putInStorage, uploadMessage } from '#lib/upload.js';

	type Deleting = { kind: 'object'; key: string } | { kind: 'output'; order: string };

	const res = new OwnResource<Storage>();
	const accountId = $derived(page.params.accountId ?? '');
	const path = $derived(accountHref(accountId, 'storage'));
	const objectsPaging = new Paging('storage-objects');
	const outputsPaging = new Paging('storage-outputs');

	onMount(() => {
		void res.load(() => `${page.url.pathname}${under ? `?under=${encodeURIComponent(under)}` : ''}`);
		res.rereadOnStorageChanges();
		res.rereadOnFacts(new Set(['OutputsStored', 'OutputForgotten', 'OutputExpired']));
		return () => res.dispose();
	});

	const under = $derived(underOf(page.url.searchParams.get('under')));
	const files = $derived(filesUnder(res.data?.objects ?? [], under));
	const objects = $derived(objectsPaging.of(files));
	const outputs = $derived(outputsPaging.of(res.data?.outputs ?? []));

	let file = $state<File | null>(null);
	let key = $state('');
	let uploading = $state(false);
	let uploadError = $state('');
	let uploaded = $state('');
	let deleting = $state<Deleting | null>(null);
	let working = $state(false);
	let fetching = $state<string | null>(null);

	function chose(e: Event) {
		file = (e.currentTarget as HTMLInputElement).files?.[0] ?? null;
		key = file ? (ownKeyOf(file.name, '') ?? '') : '';
		uploadError = '';
		uploaded = '';
	}

	async function upload() {
		const fault = uploadFault(key, file?.size ?? null);
		if (fault || !file) {
			uploadError = fault ?? 'Choose a file.';
			return;
		}
		uploading = true;
		uploadError = '';
		try {
			await putInStorage(path, key, file);
			uploaded = key;
			await res.refresh();
		} catch (err) {
			uploadError = uploadMessage(err);
		} finally {
			uploading = false;
		}
	}

	function save(url: string, name: string) {
		const a = document.createElement('a');
		a.href = url;
		a.download = name;
		a.rel = 'noopener';
		a.click();
	}

	async function downloadObject(objectKey: string) {
		fetching = objectKey;
		try {
			const got = await fetchOwn<ObjectUrl>(`${path}?key=${encodeURIComponent(objectKey)}`);
			save(got.url, objectKey.split('/').pop() ?? objectKey);
		} catch (err) {
			handlePromiseError(err, 'Could not download the file.');
		} finally {
			fetching = null;
		}
	}

	async function downloadOutput(order: string) {
		fetching = order;
		try {
			const output = await fetchOwn<JobOutput>(accountHref(accountId, `orders/${order}/output`));
			if (!output.url) throw new Error('The output has no download.');
			save(output.url, `output-${order.slice(0, 8)}.tar.gz`);
		} catch (err) {
			handlePromiseError(err, 'Could not download the output.');
		} finally {
			fetching = null;
		}
	}

	async function confirmDelete() {
		const target = deleting;
		if (!target || working) return;
		working = true;
		try {
			await postOwn(path, target.kind === 'object' ? { action: 'delete-objects', key: target.key } : { action: 'forget-job-output', order: target.order });
			deleting = null;
			await res.refresh();
		} catch (err) {
			handlePromiseError(err, 'Could not delete it.');
		} finally {
			working = false;
		}
	}
</script>

<PageIntro label="About Storage" text="What your account stores: the files you or your agent uploaded, which an order reads under /input, and what your orders left in /output. Everything here counts toward the quota. Each item is kept as long as its own value, else the account's storage.keep_days, says, then deleted." />

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="Sign in to see what your account stores." />

{#if res.data}
	{@const s = res.data}
	{@const share = usedShare(s)}
	{@const cut = outputsCut(s)}
	<div class="tiles">
		<StatTile label="Used" value={formatBytes(s.used_bytes)} sub={share === null ? 'no quota set' : `${formatPercent(share)} of ${formatBytes(s.quota_bytes)}`} />
		<StatTile label="Files" value={formatNumber(s.objects.length, 0) + (s.next ? '+' : '')} />
		<StatTile label="Outputs" value={formatNumber(s.outputs?.length ?? 0, 0) + (cut ? '+' : '')} />
	</div>
	{#if s.over_quota}<p class="error" role="status">Your storage is full: new uploads and new orders are refused until you delete something.</p>{/if}

	<ContentCard title="Upload a file" subtitle="Up to 1 GiB from this page. A model file named as a server loads it, such as checkpoint.pt, shows in the Playground's Models tab." info>
		<div class="upload">
			<label class="field">
				<span>File</span>
				<input type="file" onchange={chose} disabled={uploading} />
			</label>
			<label class="field">
				<span>Key</span>
				<input type="text" class="mono" bind:value={key} placeholder="models/checkpoint.pt" maxlength="256" disabled={uploading} />
			</label>
			<button class="btn-primary" type="button" onclick={upload} disabled={uploading || !file}>{uploading ? 'Uploading…' : 'Upload'}</button>
		</div>
		{#if uploadError}<p class="error" role="status">{uploadError}</p>{/if}
		{#if uploaded}<p class="notice muted" role="status">Stored as {uploaded}. An order reads it at /input/{uploaded}.</p>{/if}
	</ContentCard>

	<ContentCard title="Files" subtitle="What you or your agent uploaded, by key" info>
		{#if under}<p class="notice muted">Only <span class="mono">{under}</span>, which an order read. <a href={path} data-sveltekit-reload>Show every file</a></p>{/if}
		{#if files.length === 0}
			<EmptyState title="No files" description={under ? 'Nothing is stored under it now: it was deleted since the order read it.' : 'Upload one above, or have your agent upload it with request-upload.'} />
		{:else}
			<div class="table-scroll" {@attach fitTable}>
				<table class="data-table">
					<thead><tr><th>Key</th><th class="right">Size</th><th>Stored</th><th>Kept</th><th></th></tr></thead>
					<tbody>
						{#each objects.items as o (o.key)}
							<tr>
								<td data-label="Key" class="mono path">{o.key}</td>
								<td data-label="Size" class="num right">{formatBytes(o.bytes)}</td>
								<td data-label="Stored">{formatTime(o.stored_at)}</td>
								<td data-label="Kept">{#if keptWithOutput(o.key)}<span class="muted">With its order's output</span>{:else if o.expires_at !== undefined}<ExpiryControl {path} target={{ key: o.key }} expiresAt={o.expires_at} expiry={o.expiry} onchanged={() => res.refresh()} />{/if}</td>
								<td class="row-actions">
									<button class="btn-secondary small" type="button" onclick={() => downloadObject(o.key)} disabled={fetching === o.key}>{fetching === o.key ? 'Asking…' : 'Download'}</button>
									<button class="btn-secondary small" type="button" onclick={() => (deleting = { kind: 'object', key: o.key })}>Delete</button>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<Pager shown={objects} paging={objectsPaging} label="Pages of files" />
			{#if s.next}<p class="notice muted">Only the first {formatNumber(s.objects.length, 0)} are listed here; your agent lists the rest with get-storage.</p>{/if}
		{/if}
	</ContentCard>

	<ContentCard title="Orders' outputs" subtitle="What each order left in /output, stored as one archive, newest first" info>
		{#if (s.outputs?.length ?? 0) === 0}
			<EmptyState title="No stored outputs" description="An order that writes to /output stores it here when it ends." />
		{:else}
			<div class="table-scroll" {@attach fitTable}>
				<table class="data-table">
					<thead><tr><th>Order</th><th>What ran</th><th class="right">Size</th><th>Kept</th><th></th></tr></thead>
					<tbody>
						{#each outputs.items as o (o.order)}
							{@const sent = argsLine(o.args)}
							<tr>
								<td data-label="Order" class="mono"><a href={accountHref(accountId, `orders/${o.order}?from=storage`)}>{shortId(o.order, 8)}</a></td>
								<td data-label="What ran" class="mono what" title={[o.image, argsText(o.args)].filter(Boolean).join(' ') || undefined}>
									<span class="line">{imageName(o.image) ?? '—'}</span>
									{#if sent}<span class="line muted args">{sent}</span>{/if}
								</td>
								<td data-label="Size" class="num right">{formatBytes(o.bytes)}</td>
								<td data-label="Kept">{#if o.expires_at !== undefined}<ExpiryControl {path} target={{ order: o.order }} expiresAt={o.expires_at} expiry={o.expiry} onchanged={() => res.refresh()} />{/if}</td>
								<td class="row-actions">
									<button class="btn-secondary small" type="button" onclick={() => downloadOutput(o.order)} disabled={fetching === o.order}>{fetching === o.order ? 'Asking…' : 'Download'}</button>
									<button class="btn-secondary small" type="button" onclick={() => (deleting = { kind: 'output', order: o.order })}>Delete</button>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<Pager shown={outputs} paging={outputsPaging} label="Pages of outputs" />
			{#if cut}<p class="notice muted">Only the newest {formatNumber(s.outputs?.length ?? 0, 0)} are listed here; your agent reads any order's with get-job-output.</p>{/if}
		{/if}
	</ContentCard>
{/if}

<ConfirmModal
	show={deleting !== null}
	title={deleting?.kind === 'output' ? 'Delete this output?' : 'Delete this file?'}
	message={deleting?.kind === 'output'
		? `The output of order ${deleting.order.slice(0, 8)} is deleted for good, and an order that reads it fails at its fetch.`
		: `${deleting?.key ?? ''} is deleted for good, and an order that reads it fails at its fetch.`}
	confirmLabel={working ? 'Deleting…' : 'Delete'}
	variant="danger"
	onconfirm={confirmDelete}
	oncancel={() => (deleting = null)}
/>

<style>
	.what {
		max-width: 18rem;
	}

	.what .line {
		display: block;
		overflow-wrap: anywhere;
	}

	.what .args {
		font-size: 0.74rem;
	}

	@media (min-width: 641px) {
		:global(.data-table:not(.stacked)) .what .line {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 12px;
	}

	.upload {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 12px;
	}

	.field {
		display: grid;
		gap: 4px;
		font-size: 0.82rem;
		color: var(--color-text-med);
		min-width: 0;
		flex: 1 1 220px;
	}

	.row-actions {
		display: flex;
		gap: 6px;
		justify-content: flex-end;
	}

	.small {
		padding: 5px 10px;
		font-size: 0.78rem;
	}

	.notice {
		margin: 0;
		font-size: 0.82rem;
	}

	.error {
		margin: 0;
		font-size: 0.82rem;
		color: var(--color-danger);
	}

	.path {
		word-break: break-all;
	}
</style>
