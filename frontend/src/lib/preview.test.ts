import { describe, expect, it, vi } from 'vitest';
import { PREVIEW_BYTES, PreviewError, previewMessage, previewOf, readAgain, readExample, readFile } from './preview';

const bytesOf = (s: string) => new TextEncoder().encode(s);

const BUGGY = { split: 'train', pair: 3, path: 'src/a.py', code: 'def f(x):\n    return x + 1\n', bug_line: 2, original: 'x + 1', changed: 'x - 1' };
const CLEAN = { split: 'train', pair: 3, path: 'src/a.py', code: 'def f(x):\n    return x + 1\n', bug_line: null };
const JSONL = `${JSON.stringify(BUGGY)}\n${JSON.stringify(CLEAN)}\n`;

const EXAMPLE = { title: 'An example', url: 'https://raw.example/data.jsonl', bytes: 12_000_000, sha256: 'a'.repeat(64) };

describe('a preview of JSON Lines', () => {
	it('shows one card per row: short fields on one line, a multi-line string as its own block under its key', () => {
		const p = previewOf(bytesOf(JSONL), JSONL.length, 'en-GB');
		expect(p).toEqual({
			kind: 'rows',
			header: `All 2 rows, ${JSONL.length} B`,
			rows: [
				{ line: 'split: train · pair: 3 · path: src/a.py · bug_line: 2 · original: x + 1 · changed: x - 1', blocks: [{ key: 'code', value: BUGGY.code }] },
				{ line: 'split: train · pair: 3 · path: src/a.py · bug_line: null', blocks: [{ key: 'code', value: CLEAN.code }] }
			]
		});
	});

	it('drops the last row when the slice cut it, and says how many rows of the whole file it shows', () => {
		const sliced = bytesOf(`${JSONL}{"split":"tr`);
		const p = previewOf(sliced, 12_000_000, 'en-GB');
		expect(p.kind).toBe('rows');
		expect(p.header).toBe('First 2 rows of 11 MiB');
		expect(p.kind === 'rows' && p.rows.length).toBe(2);
	});

	it('keeps the last row when the whole file fits, even without a closing newline', () => {
		const whole = JSONL.trimEnd();
		const p = previewOf(bytesOf(whole), whole.length, 'en-GB');
		expect(p.kind === 'rows' && p.rows.length).toBe(2);
		expect(p.header).toBe(`All 2 rows, ${whole.length} B`);
	});

	it('names one row as a row', () => {
		const one = `${JSON.stringify({ a: 1 })}\n`;
		expect(previewOf(bytesOf(one), one.length, 'en-GB').header).toBe(`All 1 row, ${one.length} B`);
	});

	it('shows a nested value as compact JSON on the line', () => {
		const line = `${JSON.stringify({ tags: ['a', 'b'], meta: { n: 1 } })}\n`;
		const p = previewOf(bytesOf(line), line.length, 'en-GB');
		expect(p.kind === 'rows' && p.rows[0]?.line).toBe('tags: ["a","b"] · meta: {"n":1}');
	});
});

describe('a preview of anything else', () => {
	it('shows plain text as it is', () => {
		const text = 'First Citizen:\nBefore we proceed any further, hear me speak.\n';
		expect(previewOf(bytesOf(text), text.length, 'en-GB')).toEqual({ kind: 'text', header: `All of ${text.length} B`, text });
	});

	it('cuts a sliced text at its last newline, and says how much of the whole file it shows', () => {
		const text = `${'line of text\n'.repeat(1260)}half a li`;
		const p = previewOf(bytesOf(text), 1_150_000, 'en-GB');
		expect(p.kind).toBe('text');
		expect(p.header).toBe('First 16 KiB of 1 MiB');
		expect(p.kind === 'text' && p.text.endsWith('line of text')).toBe(true);
		expect(p.kind === 'text' && p.text.includes('half')).toBe(false);
	});

	it('falls back to text when any line is not a JSON object', () => {
		const mixed = `${JSON.stringify({ a: 1 })}\nnot json\n${JSON.stringify({ b: 2 })}\n`;
		expect(previewOf(bytesOf(mixed), mixed.length, 'en-GB').kind).toBe('text');
		const arrays = '[1,2]\n[3,4]\n';
		expect(previewOf(bytesOf(arrays), arrays.length, 'en-GB').kind).toBe('text');
	});

	it('shows an empty file as text', () => {
		expect(previewOf(new Uint8Array(), 0, 'en-GB')).toEqual({ kind: 'text', header: 'All of 0', text: '' });
	});
});

describe('reading the example', () => {
	it('asks for its first 16 KB only, without credentials, and measures it against the whole file', async () => {
		const fetchFn = vi.fn(async () => new Response(JSONL, { status: 206 }));
		const p = await readExample(EXAMPLE, fetchFn);
		const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(EXAMPLE.url);
		expect(init).toMatchObject({ credentials: 'omit', headers: { Range: `bytes=0-${PREVIEW_BYTES - 1}` } });
		expect(p.header).toBe('First 2 rows of 11 MiB');
	});

	it('reads only the first 16 KB of a whole file answered with a 200', async () => {
		const body = 'x\n'.repeat(PREVIEW_BYTES);
		const p = await readExample({ ...EXAMPLE, bytes: body.length }, vi.fn(async () => new Response(body, { status: 200 })));
		expect(p.kind === 'text' && p.text.length).toBe(PREVIEW_BYTES - 1);
	});

	it('says in one line when it cannot be read', async () => {
		await expect(readExample(EXAMPLE, vi.fn(async () => new Response('', { status: 404 })))).rejects.toBeInstanceOf(PreviewError);
		const err = await readExample(EXAMPLE, vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')))).catch((e) => e);
		expect(err).toBeInstanceOf(PreviewError);
		expect(previewMessage(err)).toBe('The example could not be read just now. Check your connection and try again.');
	});
});

describe('reading a file of the person', () => {
	it('slices its first 16 KB and measures it against the whole file', async () => {
		const file = new Blob([JSONL, 'y'.repeat(PREVIEW_BYTES)]);
		const p = await readFile(file);
		expect(p.kind).toBe('rows');
		expect(p.header.startsWith('First 2 rows of ')).toBe(true);
	});

	it('reads again only what was never read or failed, so a failed preview can be tried again', () => {
		expect(readAgain(undefined)).toBe(true);
		expect(readAgain({ failed: 'The example could not be read just now.' })).toBe(true);
		expect(readAgain(null)).toBe(false);
		expect(readAgain({ preview: { kind: 'text', header: 'h', text: 't' } })).toBe(false);
	});
});
