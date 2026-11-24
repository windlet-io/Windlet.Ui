import { describe, expect, it } from 'vitest';
import { applyEnvelope, EMPTY_LIVE } from './liveFold';
import { ownKeyOf } from './playground';
import { uploadFault, usedShare } from './storage';

describe('the Storage page (spec#344)', () => {
	it('says how much of the quota is used, never past all of it', () => {
		expect(usedShare({ used_bytes: 1, quota_bytes: 4 })).toBe(0.25);
		expect(usedShare({ used_bytes: 9, quota_bytes: 4 })).toBe(1);
		expect(usedShare({ used_bytes: 0, quota_bytes: 0 })).toBe(1);
	});

	it('refuses an upload in words before anything is sent', () => {
		expect(uploadFault('models/checkpoint.pt', 1)).toBeNull();
		expect(uploadFault('models/checkpoint.pt', null)).toBe('Choose a file.');
		expect(uploadFault('models/checkpoint.pt', 0)).toBe('The file is empty.');
		expect(uploadFault('models/checkpoint.pt', 1024 ** 3 + 1)).toContain('1 GiB');
		expect(uploadFault('orders/x/checkpoint.pt', 1)).toContain('never under orders/');
		expect(uploadFault('', 1)).toContain('key');
	});

	it("offers a file's own name as its key, so a model file keeps the name a server loads", () => {
		expect(ownKeyOf('checkpoint.pt', '')).toBe('checkpoint.pt');
		expect(ownKeyOf('C:\\runs\\my run.pt', '')).toBe('my-run.pt');
		expect(ownKeyOf('checkpoint.pt')).toBe('playground/checkpoint.pt');
	});

	it('keeps the last StorageChanged the stream told, so the page reads get-storage again', () => {
		const told = applyEnvelope(EMPTY_LIVE, { id: 'e-1', type: 'StorageChanged', time: '2026-11-24T00:00:00Z', data: { event: 'ObjectStored' } } as Parameters<typeof applyEnvelope>[1]);
		expect(told.storageChanged).toBe('e-1');
		expect(applyEnvelope(told, { id: 'e-1', type: 'StorageChanged', time: '2026-11-24T00:00:00Z', data: {} } as Parameters<typeof applyEnvelope>[1])).toBe(told);
	});
});
