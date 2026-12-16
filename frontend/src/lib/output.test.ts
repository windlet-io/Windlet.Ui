import { describe, expect, it } from 'vitest';
import type { JobOutput } from './apiTypes';
import { listingOf, machineOutputs, outputNotice, outputOffers, showsOutput } from './output';

const stored: JobOutput = {
	order: 'o-1',
	state: 'stored',
	bytes: 1024,
	files: [{ path: 'checkpoint.pt', bytes: 1000 }],
	files_truncated: false,
	reason: null,
	url: 'https://store.example/o-1?sig=abc',
	url_expires_at: '2026-11-09T10:15:00Z'
};

describe("an order's output", () => {
	it('shows a card for every state but none, which an order that never started has', () => {
		expect(['none', 'pending', 'stored', 'failed', 'forgotten', undefined].map((s) => showsOutput(s as JobOutput['state'] | undefined))).toEqual([false, true, true, true, true, false]);
	});

	it('keeps the listing and never the download address, which expires and is asked for on each download', () => {
		const listing = listingOf(stored);
		expect(listing).toEqual({ state: 'stored', bytes: 1024, files: stored.files, files_truncated: false, reason: null, loadable: [] });
		expect(JSON.stringify(listing)).not.toContain('sig=abc');
	});

	it('keeps where an output in the team\'s own store is and its hash, with no address to download', () => {
		const own = listingOf({ ...stored, url: undefined, url_expires_at: undefined, store: { url: 'azure-blob:https://teamacct.blob.core.windows.net/models', key: 'orders/o-1/output.tar' }, sha256: 'a'.repeat(64) });
		expect(own.store).toEqual({ url: 'azure-blob:https://teamacct.blob.core.windows.net/models', key: 'orders/o-1/output.tar' });
		expect(own.sha256).toBe('a'.repeat(64));
	});

	it('offers a download, its expiry and loading only for a read output in Windlet\'s storage', () => {
		const here = listingOf({ ...stored, expires_at: '2026-12-30T00:00:00Z', expiry: 'account', loadable: ['model.safetensors'] });
		const theirs = listingOf({ ...stored, url: undefined, url_expires_at: undefined, loadable: ['model.safetensors'], store: { url: 'azure-blob:https://teamacct.blob.core.windows.net/models', key: 'orders/o-1/output.tar' }, sha256: 'a'.repeat(64) });
		expect(outputOffers('stored', here)).toEqual({ download: true, expiry: true, load: true });
		expect(outputOffers('stored', listingOf(stored))).toEqual({ download: true, expiry: false, load: false });
		expect(outputOffers('stored', theirs)).toEqual({ download: false, expiry: false, load: false });
		expect(outputOffers('stored', null)).toEqual({ download: false, expiry: false, load: false });
		expect(outputOffers('pending', here)).toEqual({ download: false, expiry: false, load: false });
	});

	it('says a forgotten output in the team\'s own store stays there', () => {
		expect(outputNotice('forgotten', null, true)).toContain("stays in your team's own store");
		expect(outputNotice('forgotten', null)).toBe('Deleted with forget-job-output.');
	});

	it('keeps which of its files a model server loads', () => {
		expect(listingOf({ ...stored, loadable: ['checkpoint.pt'] }).loadable).toEqual(['checkpoint.pt']);
	});

	it('says what each state means, a failure in the platform\'s own words', () => {
		expect(outputNotice('pending', null)).toBe('Its node is uploading what the job left in /output.');
		expect(outputNotice('failed', 'The store refused its parts.')).toBe('Not stored: The store refused its parts.');
		expect(outputNotice('failed', null)).toBe('Not stored.');
		expect(outputNotice('forgotten', null)).toBe('Deleted with forget-job-output.');
		expect(outputNotice('forgotten', 'it expired 7 days after it was stored')).toBe('Deleted: it expired 7 days after it was stored.');
		expect(outputNotice('stored', null)).toBeNull();
	});
});

describe("a machine's outputs", () => {
	const w = (order: string, holder: string, output_state: JobOutput['state'] | null | undefined, ended_at: string | null) => ({ order, holder, output_state, ended_at });

	it("lists the account's own orders whose output is stored, uploading or not stored, the newest end first, never another account's, an unended one or a deleted one", () => {
		const shown = machineOutputs([
			w('old', 'self', 'stored', '2026-11-27T09:00:00Z'),
			w('none', 'self', 'none', '2026-11-28T09:00:00Z'),
			w('theirs', 'ab12cd34', 'stored', '2026-11-28T10:00:00Z'),
			w('gone', 'self', 'forgotten', '2026-11-28T11:00:00Z'),
			w('up', 'self', 'pending', '2026-11-28T08:00:00+02:00'),
			w('bad', 'self', 'failed', '2026-11-28T07:00:00Z'),
			w('live', 'self', undefined, null),
			w('unsaid', 'self', null, '2026-11-28T12:00:00Z')
		]);
		expect(shown.map((o) => o.order)).toEqual(['bad', 'up', 'old']);
	});
});
