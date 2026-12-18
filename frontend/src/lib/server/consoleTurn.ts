import type { RequestEvent } from '@sveltejs/kit';
import { withSession } from './fetchTyped';
import { refuseAccount, routeAccount } from './proxy';
import { getApiOrigin, isMockMode, json } from './utils';

const MAX_BODY = 512 * 1024;
const TOO_LONG = 'The conversation is too long. Start a new one.';
const NO_ANSWER = 'The Console could not answer just now.';

export async function forwardConsoleTurn(event: RequestEvent): Promise<Response> {
	const refused = refuseAccount(event);
	if (refused) return refused;
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to use the Console.' }, 401);
	if (isMockMode()) return json({ error: 'The Console needs the real API: it is off in mock mode.' }, 503);
	const origin = getApiOrigin();
	if (!origin) return json({ error: 'The Windlet API is not configured.' }, 503);

	if (Number(event.request.headers.get('content-length') ?? 0) > MAX_BODY) return json({ error: TOO_LONG }, 413);
	const body = await event.request.text();
	if (body.length > MAX_BODY) return json({ error: TOO_LONG }, 413);

	let upstream: Response;
	try {
		upstream = await event.fetch(`${origin}/api/console/tenants/${encodeURIComponent(routeAccount(event))}/turns`, {
			method: 'POST',
			headers: withSession(event, { 'Content-Type': 'application/json', Accept: 'text/event-stream' }),
			body,
			signal: event.request.signal
		});
	} catch (err) {
		console.error(`[console] the API could not be reached: ${err instanceof Error ? err.name : 'the request failed'}`);
		return json({ error: 'The Console could not be reached. Try again in a moment.' }, 502);
	}

	if (!upstream.ok || !upstream.body) return json({ error: await errorOf(upstream) }, [401, 429, 503].includes(upstream.status) ? upstream.status : 502);
	return new Response(upstream.body, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } });
}

async function errorOf(upstream: Response): Promise<string> {
	try {
		const answer = (await upstream.json()) as { error?: unknown };
		return typeof answer?.error === 'string' && answer.error ? answer.error : NO_ANSWER;
	} catch {
		return NO_ANSWER;
	}
}
