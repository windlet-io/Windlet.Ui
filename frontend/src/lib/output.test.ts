import { describe, expect, it } from 'vitest';
import type { JobOutput } from './apiTypes';
import { listingOf, outputNotice, showsOutput } from './output';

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

	it('keeps which of its files a model server loads', () => {
		expect(listingOf({ ...stored, loadable: ['checkpoint.pt'] }).loadable).toEqual(['checkpoint.pt']);
	});

	it('says what each state means, a failure in the platform\'s own words', () => {
		expect(outputNotice('pending', null)).toBe('Its node is uploading what the job left in /output.');
		expect(outputNotice('failed', 'The store refused its parts.')).toBe('Not stored: The store refused its parts.');
		expect(outputNotice('failed', null)).toBe('Not stored.');
		expect(outputNotice('forgotten', null)).toBe('Deleted with forget-job-output.');
		expect(outputNotice('stored', null)).toBeNull();
	});
});
