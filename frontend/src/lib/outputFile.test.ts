import { describe, expect, it, vi } from 'vitest';
import type { JobOutput } from './apiTypes';
import { archiveNameOf, fileNameOf, outputFilePath, readOutputFile, readsAlone } from './outputFile';

const one: JobOutput = {
	order: 'o-1',
	state: 'stored',
	bytes: 10240,
	files: [{ path: 'run/losses.json', bytes: 5 }],
	files_truncated: false,
	reason: null,
	archive: 'output.tar',
	url: 'https://store.example/o-1/output.tar?sig=abc',
	file: { path: 'run/losses.json', bytes: 5, range: '512-516' }
};

describe('one file of an output', () => {
	it('is read alone only from a plain output.tar', () => {
		expect([readsAlone('output.tar'), readsAlone('output.tar.gz'), readsAlone(undefined)]).toEqual([true, false, false]);
	});

	it('is saved under its own name, and the whole archive under its kind', () => {
		expect([fileNameOf('run/losses.json'), fileNameOf('losses.json')]).toEqual(['losses.json', 'losses.json']);
		expect([archiveNameOf('12345678-aaaa', 'output.tar'), archiveNameOf('12345678-aaaa', 'output.tar.gz')]).toEqual(['output-12345678.tar', 'output-12345678.tar.gz']);
	});

	it('is asked of the order page by its path', () => {
		expect(outputFilePath('/accounts/a/orders/o-1/output', 'run/losses 1.json')).toBe('/accounts/a/orders/o-1/output?path=run%2Flosses%201.json');
	});

	it('reads only its bytes of the archive, by their range', async () => {
		const get = vi.fn(async () => new Response('{"a"}', { status: 206 }));
		const blob = await readOutputFile(one, get as unknown as typeof fetch);
		expect(await blob.text()).toBe('{"a"}');
		expect(get).toHaveBeenCalledWith(one.url, { headers: { Range: 'bytes=512-516' } });
	});

	it('refuses a store that sends the whole archive or a cut piece', async () => {
		await expect(readOutputFile(one, (async () => new Response('whole archive', { status: 200 })) as unknown as typeof fetch)).rejects.toThrow('did not send this file alone (200)');
		await expect(readOutputFile(one, (async () => new Response('{"', { status: 206 })) as unknown as typeof fetch)).rejects.toThrow('sent 2 bytes');
	});

	it('is an empty file without asking the store, and an answer with no range or url says so', async () => {
		const get = vi.fn();
		expect((await readOutputFile({ ...one, file: { path: 'empty', bytes: 0, range: null } }, get as unknown as typeof fetch)).size).toBe(0);
		expect(get).not.toHaveBeenCalled();
		await expect(readOutputFile({ ...one, file: undefined }, get as unknown as typeof fetch)).rejects.toThrow('did not say where');
	});
});
