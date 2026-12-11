import { describe, expect, it } from 'vitest';
import { applyEnvelope, EMPTY_LIVE } from './liveFold';
import { ownKeyOf } from './playground';
import { filesUnder, keptWithOutput, outputsCut, STORAGE_LIMIT, uploadFault, usedShare } from './storage';

describe('the files an order read, shown alone (Windlet.Ui#235)', () => {
	const files = [{ key: 'data/a.jsonl' }, { key: 'data/b.jsonl' }, { key: 'data.csv' }];

	it('is the one file of a key, every file under a prefix, and all of them when none is asked', () => {
		expect(filesUnder(files, 'data/a.jsonl')).toEqual([{ key: 'data/a.jsonl' }]);
		expect(filesUnder(files, 'data/')).toEqual([{ key: 'data/a.jsonl' }, { key: 'data/b.jsonl' }]);
		expect(filesUnder(files, 'data')).toEqual([]);
		expect(filesUnder(files, null)).toEqual(files);
	});
});

describe('the Storage page (Windlet.Ui#215)', () => {
	it('says how much of the quota is used as served, past all of it when over, and none with no quota', () => {
		expect(usedShare({ used_bytes: 1, quota_bytes: 4 })).toBe(0.25);
		expect(usedShare({ used_bytes: 9, quota_bytes: 4 })).toBe(2.25);
		expect(usedShare({ used_bytes: 0, quota_bytes: 0 })).toBeNull();
	});

	it('says the outputs are cut once get-storage served as many as it was asked for', () => {
		const outputs = (n: number) => Array.from({ length: n }, (_, i) => ({ order: `o-${i}`, bytes: 1 }));
		expect(outputsCut({ outputs: outputs(STORAGE_LIMIT - 1) })).toBe(false);
		expect(outputsCut({ outputs: outputs(STORAGE_LIMIT) })).toBe(true);
		expect(outputsCut({ outputs: null })).toBe(false);
	});

	it('refuses an upload in words before anything is sent', () => {
		expect(uploadFault('models/checkpoint.pt', 1)).toBeNull();
		expect(uploadFault('models/checkpoint.pt', null)).toBe('Choose a file.');
		expect(uploadFault('models/checkpoint.pt', 0)).toBe('The file is empty.');
		expect(uploadFault('models/checkpoint.pt', 1024 ** 3 + 1)).toContain('1 GiB');
		expect(uploadFault('orders/x/checkpoint.pt', 1)).toContain('never under orders/');
		const order = '57a2f42c-0000-4000-8000-000000000001';
		expect(uploadFault(`orders/${order}/peft-epoch-1/results.md`, 1)).toBeNull();
		expect(uploadFault(`orders/${order}/results.md`, 1)).toContain('orders/<order>/<model folder>/results.md');
		expect(uploadFault(`orders/${order}/peft/adapter_config.json`, 1)).toContain('never under orders/');
		expect(uploadFault(`orders/${order}/../x/results.md`, 1)).toContain('never under orders/');
		expect(uploadFault('orders/x/peft/results.md', 1)).toContain('never under orders/');
		expect(uploadFault(`orders/${order}/peft/results.md`, 256 * 1024 + 1)).toContain('256 KiB');
		expect(uploadFault(`orders/${order}/${'a/'.repeat(30)}results.md`, 1)).toContain('never under orders/');
		expect(uploadFault(`orders/${order}/${'a'.repeat(220)}/results.md`, 1)).toContain('never under orders/');
		expect(uploadFault('', 1)).toContain('key');
	});

	it("leaves a model's results.md under orders/ to its output's expiry, and every other key to its own", () => {
		expect(keptWithOutput('orders/57a2f42c-0000-4000-8000-000000000001/peft/results.md')).toBe(true);
		expect(keptWithOutput('models/x/results.md')).toBe(false);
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
