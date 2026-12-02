import type { JobOutput } from './apiTypes';

export const PATH_MAX = 256;

export function readsAlone(archive: JobOutput['archive']): boolean {
	return archive === 'output.tar';
}

export function fileNameOf(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1) || path;
}

export function archiveNameOf(order: string, archive: JobOutput['archive']): string {
	return `output-${order.slice(0, 8)}.${archive === 'output.tar' ? 'tar' : 'tar.gz'}`;
}

export function outputFilePath(path: string, file: string): string {
	return `${path}?path=${encodeURIComponent(file)}`;
}

export async function readOutputFile(output: JobOutput, get: typeof fetch = fetch): Promise<Blob> {
	const file = output.file;
	if (!output.url || !file) throw new Error('The output did not say where this file is.');
	if (file.range === null) return new Blob([]);
	const answer = await get(output.url, { headers: { Range: `bytes=${file.range}` } });
	if (answer.status !== 206) throw new Error(`The store did not send this file alone (${answer.status}).`);
	const blob = await answer.blob();
	if (blob.size !== file.bytes) throw new Error(`The store sent ${blob.size} bytes of this file's ${file.bytes}.`);
	return blob;
}
