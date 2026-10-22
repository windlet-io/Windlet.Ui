import type { RequestEvent } from '@sveltejs/kit';
import { withSession } from './fetchTyped';
import { mockEventStream } from './mockStream';
import { refuseAccount } from './proxy';
import { getWindletApiBase, isMockMode, json } from './utils';

function sseResponse(body: ReadableStream<Uint8Array>): Response {
	return new Response(body, {
		headers: {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache, no-store, must-revalidate',
			'X-Accel-Buffering': 'no'
		}
	});
}

export async function proxyEventStream(event: RequestEvent): Promise<Response> {
	const refused = refuseAccount(event);
	if (refused) return refused;
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	const lastEventId = event.request.headers.get('last-event-id');
	if (isMockMode()) return sseResponse(mockEventStream(lastEventId, event.request.signal));
	const base = getWindletApiBase();
	if (!base) return json({ error: 'The Windlet API is not configured.' }, 503);
	const headers = withSession(event, { Accept: 'text/event-stream' });
	if (lastEventId) headers.set('Last-Event-ID', lastEventId);
	try {
		const upstream = await event.fetch(`${base}/events/stream`, { headers, signal: event.request.signal });
		if (!upstream.ok || !upstream.body) {
			const status = upstream.status === 401 || upstream.status === 403 ? upstream.status : 502;
			console.error(`[stream] ${event.url.pathname}: HTTP ${upstream.status}`);
			return json({ error: status === 502 ? 'The Windlet API did not answer. Try again in a moment.' : 'Not found.' }, status);
		}
		return sseResponse(upstream.body);
	} catch (err) {
		console.error(`[stream] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		return json({ error: 'The Windlet API did not answer. Try again in a moment.' }, 502);
	}
}
