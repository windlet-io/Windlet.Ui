import type { TemplateExample, UploadPlan } from './apiTypes';
import { OwnFetchError, postOwn } from './fetchOwn';
import { exampleFault, hexOf } from './playground';

export class UploadError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'UploadError';
	}
}

const PUT_REFUSED = 'The store did not take the file. Try again in a moment.';
const PUT_FAILED = 'The file could not be sent to your storage. Check your connection and try again.';
const NO_SINGLE = 'The Windlet API offered no single upload for this file.';
const EXAMPLE_FAILED = 'The example could not be downloaded. Check your connection and try again.';

export async function putInStorage(path: string, key: string, file: Blob, fetchFn: typeof fetch = fetch): Promise<void> {
	const { answer } = await postOwn<{ answer: UploadPlan }>(path, { action: 'request-upload', key, bytes: file.size });
	const url = answer.single?.url;
	if (!url) throw new UploadError(NO_SINGLE);
	let res: Response;
	try {
		res = await fetchFn(url, { method: 'PUT', body: file.slice(0, file.size, ''), cache: 'no-store', credentials: 'omit' });
	} catch {
		throw new UploadError(PUT_FAILED);
	}
	if (!res.ok) throw new UploadError(PUT_REFUSED);
	await postOwn(path, { action: 'complete-upload', upload: answer.upload });
}

export async function fetchExample(example: TemplateExample, fetchFn: typeof fetch = fetch): Promise<Blob> {
	let body: ArrayBuffer;
	try {
		const res = await fetchFn(example.url, { cache: 'no-store', credentials: 'omit' });
		if (!res.ok) throw new UploadError(EXAMPLE_FAILED);
		body = await res.arrayBuffer();
	} catch (err) {
		throw err instanceof UploadError ? err : new UploadError(EXAMPLE_FAILED);
	}
	const fault = exampleFault(example, body.byteLength, hexOf(await crypto.subtle.digest('SHA-256', body)));
	if (fault) throw new UploadError(fault);
	return new Blob([body]);
}

export function uploadMessage(err: unknown): string {
	if (err instanceof UploadError || err instanceof OwnFetchError) return err.message;
	return PUT_FAILED;
}
