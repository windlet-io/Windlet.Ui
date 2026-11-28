import { afterEach, describe, expect, it, vi } from 'vitest';
import { OwnFetchError } from './fetchOwn';
import { currentTrail, forgetTrail } from './support';
import { completeUpload, COMPLETE_TRIES, fetchExample, orderMessage, putInStorage, UploadError, uploadMessage } from './upload';

afterEach(() => vi.unstubAllGlobals());

const PATH = '/accounts/a/playground';
const PLAN = { upload: 'u'.repeat(32), key: 'shakespeare.txt', bytes: 5, expires_at: '2026-11-10T20:00:00Z', single: { url: 'https://store.example/b/shakespeare.txt?sig=1' } };

function routeAnswering(...answers: Response[]) {
	const route = vi.fn(async () => answers.shift() ?? new Response('{}', { status: 201 }));
	vi.stubGlobal('fetch', route);
	return route;
}

describe('a file put in the storage', () => {
	it('is asked for at its size, sent to the url the upload answered, then completed', async () => {
		const route = routeAnswering(new Response(JSON.stringify({ id: 'c', correlationId: 'c', answer: PLAN }), { status: 201 }), new Response('{}', { status: 201 }));
		const store = vi.fn(async () => new Response(null, { status: 200 }));
		await putInStorage(PATH, 'shakespeare.txt', new Blob(['hello'], { type: 'text/plain' }), store);
		expect(JSON.parse((route.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ action: 'request-upload', key: 'shakespeare.txt', bytes: 5 });
		const [url, init] = store.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(PLAN.single.url);
		expect(init).toMatchObject({ method: 'PUT', credentials: 'omit' });
		expect((init.body as Blob).size).toBe(5);
		expect((init.body as Blob).type).toBe('');
		expect(JSON.parse((route.mock.calls[1] as unknown as [string, RequestInit])[1].body as string)).toEqual({ action: 'complete-upload', upload: PLAN.upload });
	});

	it('is not completed when the store refuses it, and says so', async () => {
		const route = routeAnswering(new Response(JSON.stringify({ answer: PLAN }), { status: 201 }));
		await expect(putInStorage(PATH, 'k', new Blob(['hello']), vi.fn(async () => new Response(null, { status: 403 })))).rejects.toBeInstanceOf(UploadError);
		expect(route).toHaveBeenCalledTimes(1);
	});

	it('stops at a refusal of the upload, in the route\'s words', async () => {
		routeAnswering(new Response(JSON.stringify({ error: 'QUOTA_EXCEEDED: your storage is full.' }), { status: 400 }));
		const store = vi.fn();
		await expect(putInStorage(PATH, 'k', new Blob(['x']), store)).rejects.toEqual(new OwnFetchError(400, 'QUOTA_EXCEEDED: your storage is full.'));
		expect(store).not.toHaveBeenCalled();
	});

	it('is refused when the upload offers no single url', async () => {
		routeAnswering(new Response(JSON.stringify({ answer: { ...PLAN, single: undefined, multipart: {} } }), { status: 201 }));
		await expect(putInStorage(PATH, 'k', new Blob(['x']), vi.fn())).rejects.toBeInstanceOf(UploadError);
	});
});

describe('the example of an input', () => {
	const text = new TextEncoder().encode('hello');
	const EXAMPLE = { title: 'Hello', url: 'https://example.org/v1/hello.txt', bytes: 5, sha256: '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824' };

	it('is downloaded and kept when its size and SHA-256 are the template\'s', async () => {
		const blob = await fetchExample(EXAMPLE, vi.fn(async () => new Response(text)));
		expect(blob.size).toBe(5);
	});

	it('is refused when it is not the file the template names', async () => {
		await expect(fetchExample({ ...EXAMPLE, sha256: '0'.repeat(64) }, vi.fn(async () => new Response(text)))).rejects.toThrow('SHA-256');
		await expect(fetchExample({ ...EXAMPLE, bytes: 6 }, vi.fn(async () => new Response(text)))).rejects.toThrow('5 bytes');
	});

	it('says it could not be downloaded when the address fails or refuses', async () => {
		await expect(fetchExample(EXAMPLE, vi.fn(async () => new Response('', { status: 404 })))).rejects.toThrow('could not be downloaded');
		await expect(fetchExample(EXAMPLE, vi.fn(async () => Promise.reject(new TypeError('offline'))))).rejects.toThrow('could not be downloaded');
	});
});

describe('what a failed upload says', () => {
	it('is its own words, or that the file could not be sent', () => {
		expect(uploadMessage(new UploadError('x'))).toBe('x');
		expect(uploadMessage(new OwnFetchError(400, 'y'))).toBe('y');
		expect(uploadMessage(new TypeError('z'))).toContain('could not be sent');
	});
});

describe('an upload completed', () => {
	const pause = vi.fn(async () => {});

	it('is sent again while the store is still finishing, as the API says is safe, until it answers', async () => {
		const route = routeAnswering(new Response(JSON.stringify({ error: 'The Windlet API did not answer.' }), { status: 502 }), new Response('{}', { status: 201 }));
		await completeUpload(PATH, PLAN.upload, pause);
		expect(route).toHaveBeenCalledTimes(2);
	});

	it('sends no more once the person left during a pause', async () => {
		const route = vi.fn(async () => new Response('{}', { status: 502 }));
		vi.stubGlobal('fetch', route);
		const leaving = new AbortController();
		const leave = vi.fn(async () => leaving.abort());
		await expect(completeUpload(PATH, PLAN.upload, leave, leaving.signal)).rejects.toMatchObject({ status: 502 });
		expect(route).toHaveBeenCalledTimes(1);
	});

	it('leaves one line on the support trail however often it is sent again', async () => {
		forgetTrail();
		vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 502 })));
		await expect(completeUpload(PATH, PLAN.upload, pause)).rejects.toMatchObject({ status: 502 });
		expect(currentTrail().filter((l) => l.endsWith('complete-upload'))).toHaveLength(1);
	});

	it('stops at a refusal, and after its tries', async () => {
		routeAnswering(new Response(JSON.stringify({ error: 'Bytes: 4 B arrived.' }), { status: 400 }));
		await expect(completeUpload(PATH, PLAN.upload, pause)).rejects.toMatchObject({ status: 400 });
		const route = vi.fn(async () => new Response('{}', { status: 502 }));
		vi.stubGlobal('fetch', route);
		await expect(completeUpload(PATH, PLAN.upload, pause)).rejects.toMatchObject({ status: 502 });
		expect(route).toHaveBeenCalledTimes(COMPLETE_TRIES);
	});
});

describe('what a failed order says', () => {
	it('is the refusal when the route refused it, and that it may have been placed otherwise', () => {
		expect(orderMessage(new OwnFetchError(400, 'Inputs: x is not in your storage.'))).toBe('Inputs: x is not in your storage.');
		expect(orderMessage(new OwnFetchError(502, 'The Windlet API did not answer.'))).toContain('may have been placed');
		expect(orderMessage(new TypeError('offline'))).toContain('may have been placed');
		expect(orderMessage(new UploadError('The order was placed, but its page did not open: find it among the orders under Cards.'))).toBe('The order was placed, but its page did not open: find it among the orders under Cards.');
	});
});
