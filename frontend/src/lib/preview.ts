import type { TemplateExample } from './apiTypes';
import { formatBytes, formatLocale } from './format';

export const PREVIEW_BYTES = 16384;

export interface PreviewField {
	key: string;
	value: string;
}

export interface PreviewRow {
	line: string;
	blocks: PreviewField[];
}

export type Preview = { kind: 'rows'; header: string; rows: PreviewRow[] } | { kind: 'text'; header: string; text: string };

export class PreviewError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'PreviewError';
	}
}

const EXAMPLE_UNREAD = 'The example could not be read just now. Check your connection and try again.';
const FILE_UNREAD = 'Your file could not be read.';

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function scalarOf(v: unknown): string {
	return typeof v === 'string' ? v : JSON.stringify(v);
}

function rowOf(record: Record<string, unknown>): PreviewRow {
	const fields: string[] = [];
	const blocks: PreviewField[] = [];
	for (const [key, value] of Object.entries(record)) {
		if (typeof value === 'string' && value.includes('\n')) blocks.push({ key, value });
		else fields.push(`${key}: ${scalarOf(value)}`);
	}
	return { line: fields.join(' · '), blocks };
}

function recordsOf(lines: string[]): Record<string, unknown>[] | null {
	const records: Record<string, unknown>[] = [];
	for (const line of lines) {
		let parsed: unknown;
		try {
			parsed = JSON.parse(line);
		} catch {
			return null;
		}
		if (!isRecord(parsed)) return null;
		records.push(parsed);
	}
	return records.length > 0 ? records : null;
}

export function previewOf(bytes: Uint8Array, total: number, locale = formatLocale()): Preview {
	const cut = bytes.length < total;
	let text = new TextDecoder('utf-8').decode(bytes);
	if (cut) {
		const end = text.lastIndexOf('\n');
		text = end >= 0 ? text.slice(0, end) : text.replace(/�+$/, '');
	}
	const size = formatBytes(total, locale);
	const records = recordsOf(text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim() !== ''));
	if (records) {
		const n = records.length;
		const rows = `${n} ${n === 1 ? 'row' : 'rows'}`;
		return { kind: 'rows', header: cut ? `First ${rows} of ${size}` : `All ${rows}, ${size}`, rows: records.map(rowOf) };
	}
	const shown = formatBytes(new TextEncoder().encode(text).length, locale);
	return { kind: 'text', header: cut ? `First ${shown} of ${size}` : `All of ${size}`, text };
}

async function firstBytes(res: Response): Promise<Uint8Array> {
	if (!res.body) return new Uint8Array(await res.arrayBuffer()).slice(0, PREVIEW_BYTES);
	const reader = res.body.getReader();
	const parts: Uint8Array[] = [];
	let read = 0;
	while (read < PREVIEW_BYTES) {
		const { done, value } = await reader.read();
		if (done) break;
		parts.push(value);
		read += value.length;
	}
	if (read >= PREVIEW_BYTES) void reader.cancel().catch(() => undefined);
	const all = new Uint8Array(read);
	let at = 0;
	for (const p of parts) {
		all.set(p, at);
		at += p.length;
	}
	return all.slice(0, PREVIEW_BYTES);
}

export async function readExample(example: TemplateExample, fetchFn: typeof fetch = fetch, signal?: AbortSignal): Promise<Preview> {
	let bytes: Uint8Array;
	try {
		const res = await fetchFn(example.url, { headers: { Range: `bytes=0-${PREVIEW_BYTES - 1}` }, credentials: 'omit', signal });
		if (res.status !== 206 && res.status !== 200) throw new PreviewError(EXAMPLE_UNREAD);
		bytes = await firstBytes(res);
	} catch (err) {
		throw err instanceof PreviewError ? err : new PreviewError(EXAMPLE_UNREAD);
	}
	return previewOf(bytes, example.bytes);
}

export async function readFile(file: Blob): Promise<Preview> {
	let bytes: Uint8Array;
	try {
		bytes = new Uint8Array(await file.slice(0, PREVIEW_BYTES).arrayBuffer());
	} catch {
		throw new PreviewError(FILE_UNREAD);
	}
	return previewOf(bytes, file.size);
}

export type Reading = { preview: Preview } | { failed: string } | null;

export function readAgain(reading: Reading | undefined): boolean {
	return reading === undefined || (reading !== null && 'failed' in reading);
}

export function previewMessage(err: unknown): string {
	return err instanceof PreviewError ? err.message : 'The preview could not be shown.';
}
