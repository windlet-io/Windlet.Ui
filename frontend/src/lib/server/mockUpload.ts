import type { RequestEvent } from '@sveltejs/kit';
import { mockReceiveUpload } from './mockData';
import { refuseAccount } from './proxy';
import { isMockMode, json } from './utils';

const UPLOAD = /^[0-9a-f]{32}$/;

export async function receiveMockUpload(event: RequestEvent): Promise<Response> {
	if (!isMockMode()) return json({ error: 'Not found.' }, 404);
	const refused = refuseAccount(event);
	if (refused) return refused;
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	const upload = event.params.upload;
	if (!upload || !UPLOAD.test(upload)) return json({ error: 'Not found.' }, 404);
	const bytes = (await event.request.arrayBuffer()).byteLength;
	return mockReceiveUpload(upload, bytes) ? new Response(null, { status: 200, headers: { ETag: `"${upload}"` } }) : json({ error: 'No open upload has that id.' }, 404);
}
