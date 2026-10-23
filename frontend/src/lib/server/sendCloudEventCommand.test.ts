import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { FetchError } from './fetchTyped';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { forgetSurfaces, SurfaceError } from './surface';
import { answer, asFetch, servingApi } from './testApi';

const env = vi.hoisted(() => ({ WINDLET_API_URL: '' }));

vi.mock('$app/env/private', () => ({
	MOCK_MODE: '',
	get WINDLET_API_URL() {
		return env.WINDLET_API_URL;
	},
	SITE_URL: '',
	BEST_ENDPOINT: '',
	HANKO_API_URL: ''
}));

const ME = '00000000-0000-4000-8000-000000000001';
const API = 'https://api.windlet.example';
const COMMANDS = `${API}/api/best/tenants/${ME}/commands`;

const command = createCloudEvent({ source: 'windlet-ui', type: 'StopJob', dataschema: 'stop-job/1.0', payload: { CorrelationId: 'o-1' } });

function eventFor(fetchFn: typeof fetch, isAuthenticated = true) {
	return { locals: { isAuthenticated, accountId: ME, userEmail: '' }, fetch: fetchFn, cookies: { get: () => 'jwt-1' } };
}

afterEach(() => {
	forgetSurfaces();
	env.WINDLET_API_URL = '';
});

describe('sendCloudEventCommand', () => {
	it("posts the CloudEvent to the commands endpoint the account's manifest names, with the session", async () => {
		env.WINDLET_API_URL = API;
		const acknowledged = { id: command.id, correlationId: command.id };
		const fetchFn = servingApi(API, ME, { [COMMANDS]: () => answer(201, acknowledged) });
		expect(await sendCloudEventCommand(eventFor(asFetch(fetchFn)), command)).toEqual(acknowledged);
		const [url, init] = fetchFn.mock.calls.at(-1) as unknown as [string, RequestInit];
		expect(url).toBe(COMMANDS);
		expect(init.method).toBe('POST');
		const headers = new Headers(init.headers);
		expect(headers.get('Content-Type')).toBe('application/cloudevents+json');
		expect(headers.get('Authorization')).toBe('Bearer jwt-1');
		expect(JSON.parse(init.body as string)).toEqual(command);
	});

	it('refuses to send without a session, an API or a commands endpoint', async () => {
		await expect(sendCloudEventCommand(eventFor(vi.fn(), false), command)).rejects.toBeInstanceOf(FetchError);
		await expect(sendCloudEventCommand(eventFor(vi.fn()), command)).rejects.toThrow('WINDLET_API_URL');
		env.WINDLET_API_URL = API;
		const fetchFn = servingApi(API, ME, { [`${API}/.well-known/best/${ME}`]: () => answer(200, { best: { services: {}, capabilities: [] } }) });
		await expect(sendCloudEventCommand(eventFor(asFetch(fetchFn)), command)).rejects.toBeInstanceOf(SurfaceError);
		expect(fetchFn.mock.calls.map(([url]) => url)).not.toContain(COMMANDS);
	});
});
