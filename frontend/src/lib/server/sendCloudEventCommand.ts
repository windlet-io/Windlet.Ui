import type { CloudEvent } from '#lib/cloudEvent.js';
import { fetchRemoteApiWithAuth, FetchError, type AuthEvent } from './fetchTyped';
import { getWindletApiBase } from './utils';

type CommandEvent = AuthEvent & { locals: App.Locals; fetch: typeof fetch };

export async function sendCloudEventCommand<T extends Record<string, unknown>>(event: CommandEvent, cloudEvent: CloudEvent<T>): Promise<unknown> {
	if (!event.locals.isAuthenticated) throw new FetchError(401, 'Sign in to send a command.');
	const base = getWindletApiBase();
	if (!base) throw new Error('WINDLET_API_URL is not set.');
	return fetchRemoteApiWithAuth<unknown>(event, event.fetch, `${base}/commands`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/cloudevents+json' },
		body: JSON.stringify(cloudEvent)
	});
}
