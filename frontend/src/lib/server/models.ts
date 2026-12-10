import type { RequestEvent } from '@sveltejs/kit';
import type { AccountOrders, Menu, ModelScore, ModelScorer, Models, ModelServer, Order, OrderTemplate, Storage, TrainingRun } from '#lib/apiTypes.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { CHAT_CONTENT_MAX, chatOf, cutText, endedLoadsOf, endpointFault, evalDefaultOf, finishedWithOutput, loadedOf, loadNamesOf, MODELS_LISTED, modelsOfOutputs, modelsOfStorage, replyOf, scores, SCORES_READ, speaks } from '#lib/models.js';
import { type OwnModels, OWN_SCORES_READ, ownModelsOf, ordersToRead, PEFT_CONFIG } from '#lib/ownModels.js';
import { RUNS_COMPARED_MAX } from '#lib/runs.js';
import { FetchError, fetchRemoteApiWithAuth } from './fetchTyped';
import { mockChatReply, mockModels, mockServedOrder } from './mockData';
import { refusalOf, refuseAccount, proxyQueries, routeAccount } from './proxy';
import { menuWithin, OVERVIEW_MENU_WAIT_MS, PLAYGROUND_STORAGE_LIMIT } from './reads';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { accountSurface } from './surface';
import { getApiOrigin, getGatewayDomain, isMockMode, json } from './utils';

export const ORDERS_READ = 200;
export const REPLY_BYTES_MAX = 1024 * 1024;

const NOT_LOADED = 'The model is not loaded: load it again from Models.';
const NOT_READY = 'The model is still loading. Try again in a moment.';
const NO_ANSWER = 'The model did not answer. Try again, or unload it and load it again.';

export function readModels(event: RequestEvent): Promise<Response> {
	return proxyQueries<Models>(event, {
		read: async (run) => {
			const offered = run<{ servers?: ModelServer[]; scorers?: ModelScorer[]; templates?: OrderTemplate[] }>('get-templates').then(async (templates) => {
				const listed = templates.servers ?? [];
				const scorers = (templates.scorers ?? []).filter(scores);
				const evalDefault = evalDefaultOf(templates.templates ?? []);
				const scored =
					scorers.length === 0
						? Promise.resolve<ModelScore[] | null>([])
						: run<{ scores?: ModelScore[] }>('get-model-scores', { limit: String(SCORES_READ) }).then(
								(answer) => (answer.scores ?? []).filter((s) => s.scorer !== null),
								(err: unknown) => {
									console.error(`[proxy] ${event.url.pathname}: get-model-scores did not answer, so scores are left out: ${err instanceof Error ? err.message : String(err)}`);
									return null;
								}
							);
				for (const s of listed.filter((s) => !speaks(s)))
					console.error(`[proxy] ${event.url.pathname}: the server ${s.name} names contract ${s.contract ?? 'none'}, whose chat shape this page does not speak, so it is not offered`);
				const servers = listed.filter(speaks);
				const names = loadNamesOf(servers);
				const storage = await run<Storage>('get-storage', { limit: String(PLAYGROUND_STORAGE_LIMIT), ...(names.names.length > 0 ? { files_named: names.names.join(',') } : {}) }).catch((err: unknown) => {
					console.error(`[proxy] ${event.url.pathname}: get-storage did not answer, so stored models are left out: ${err instanceof Error ? err.message : String(err)}`);
					return null;
				});
				return { servers, scorers, evalDefault, asked: names.names.length > 0, namesCut: names.cut, storage, scoreList: await scored };
			});
			const [{ servers, scorers, evalDefault, asked, namesCut, storage, scoreList }, orders, menu] = await Promise.all([offered, run<AccountOrders>('get-orders', { limit: String(ORDERS_READ) }), menuWithin(run<Menu>('get-menu'), OVERVIEW_MENU_WAIT_MS)]);
			const fromOutputs = !asked ? { models: [], whole: true } : storage === null ? { models: [], whole: false } : modelsOfOutputs(servers, orders.orders, storage.outputs ?? []);
			const cut = namesCut || orders.orders.length >= ORDERS_READ || finishedWithOutput(orders.orders).length > MODELS_LISTED || (storage?.next ?? null) !== null;
			return {
				servers,
				models: [...fromOutputs.models, ...modelsOfStorage(servers, storage?.objects ?? [])],
				scorers,
				scores: scoreList ?? [],
				scoresUnavailable: scoreList === null,
				evalDefault,
				incomplete: servers.length > 0 && (cut || storage === null || !fromOutputs.whole),
				loaded: loadedOf(orders.orders),
				endedLoads: endedLoadsOf(orders.orders),
				menu: menu.menu,
				menuUnavailable: menu.unavailable
			};
		},
		mock: () => mockModels(),
		anonymous: { servers: [], models: [], scorers: [], scores: [], scoresUnavailable: false, evalDefault: null, incomplete: false, loaded: null, endedLoads: [], menu: null, menuUnavailable: false }
	});
}

export function readOwnModels(event: RequestEvent): Promise<Response> {
	return proxyQueries<OwnModels>(event, {
		read: async (run) => {
			const [storage, scored] = await Promise.all([
				run<Storage>('get-storage', { limit: String(PLAYGROUND_STORAGE_LIMIT), files_named: PEFT_CONFIG }),
				run<{ scores?: ModelScore[] }>('get-model-scores', { limit: String(OWN_SCORES_READ) })
			]);
			const outputs = storage.outputs ?? [];
			const scores = scored.scores ?? [];
			const { ids, cut } = ordersToRead(outputs, scores);
			const batches = Array.from({ length: Math.ceil(ids.length / RUNS_COMPARED_MAX) }, (_, i) => ids.slice(i * RUNS_COMPARED_MAX, (i + 1) * RUNS_COMPARED_MAX));
			const runs = await Promise.all(batches.map((b) => run<{ runs?: TrainingRun[] }>('get-training-runs', { orders: b.join(',') })));
			return ownModelsOf(outputs, scores, runs.flatMap((r) => r.runs ?? []), cut || outputs.length >= PLAYGROUND_STORAGE_LIMIT || scores.length >= OWN_SCORES_READ);
		},
		mock: () => ({ models: [], bases: [], evals: [], incomplete: false }),
		anonymous: { models: [], bases: [], evals: [], incomplete: false }
	});
}

interface HeldToken {
	token: string;
	kept: boolean;
	expires: number;
}

const tokens = new Map<string, { token: string; until: number; expires: number }>();

function tokenKey(event: RequestEvent, accountId: string, order: string): string {
	return `${accountId}/${order}/${event.locals.accountId}`;
}

async function tokenFor(event: RequestEvent, accountId: string, order: string): Promise<HeldToken> {
	const key = tokenKey(event, accountId, order);
	const kept = tokens.get(key);
	const asked = Date.now();
	if (kept && kept.until > asked) return { token: kept.token, kept: true, expires: kept.expires };
	const accepted = (await sendCloudEventCommand(
		event,
		createCloudEvent({ source: 'windlet-ui', type: 'IssueOrderToken', dataschema: 'issue-order-token/1.0', payload: { CorrelationId: crypto.randomUUID(), TenantId: accountId, Order: order } })
	)) as { answer?: { token?: unknown; expires_at?: unknown } } | null;
	const token = accepted?.answer?.token;
	const expires = Date.parse(String(accepted?.answer?.expires_at ?? ''));
	if (typeof token !== 'string' || !Number.isFinite(expires)) throw new FetchError(502, 'issue-order-token answered no token');
	for (const [k, t] of tokens) if (t.until <= Date.now()) tokens.delete(k);
	tokens.set(key, { token, until: asked + (expires - asked) / 2, expires });
	return { token, kept: false, expires };
}

export async function textWithin(answered: Response, most: number): Promise<string | null> {
	const reader = answered.body?.getReader();
	if (!reader) return '';
	const read = new TextDecoder();
	let text = '';
	let bytes = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return text + read.decode();
		bytes += value.byteLength;
		if (bytes > most) {
			await reader.cancel().catch(() => undefined);
			return null;
		}
		text += read.decode(value, { stream: true });
	}
}

export function forgetTokens(): void {
	tokens.clear();
}

export async function chatWithModel(event: RequestEvent): Promise<Response> {
	const refused = refuseAccount(event);
	if (refused) return refused;
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	let body: unknown;
	try {
		body = await event.request.json();
	} catch {
		return json({ error: 'The request is not a message to a model.' }, 400);
	}
	const chat = chatOf(body);
	if (typeof chat === 'string') return json({ error: chat }, 400);
	const accountId = routeAccount(event);
	if (isMockMode()) {
		const served = mockServedOrder(chat.order);
		if (!served || served.phase === 'ended') return json({ error: NOT_LOADED }, 404);
		if (!served.endpoint) return json({ error: NOT_READY }, 409);
		return json({ content: mockChatReply(chat.messages, chat.max_tokens) });
	}
	const origin = getApiOrigin();
	if (!origin) return json({ error: 'The Windlet API is not configured.' }, 503);
	let endpoint: string;
	let held: HeldToken;
	try {
		const surface = await accountSurface(event.fetch, origin, accountId);
		const { order } = await fetchRemoteApiWithAuth<{ order: Order }>(event, event.fetch, surface.query('get-order', { order: chat.order }));
		if (order.phase === 'ended' || typeof order.port !== 'number') return json({ error: NOT_LOADED }, 404);
		if (!order.endpoint) return json({ error: NOT_READY }, 409);
		const domain = getGatewayDomain();
		const fault = domain === null ? 'WINDLET_GATEWAY_DOMAIN is not a domain such as run.example.io, so no endpoint is trusted' : endpointFault(order.endpoint, chat.order, domain);
		if (fault) {
			console.error(`[proxy] ${event.url.pathname}: ${fault}`);
			return json({ error: NO_ANSWER }, 502);
		}
		endpoint = order.endpoint.replace(/\/+$/, '');
		held = await tokenFor(event, accountId, chat.order);
	} catch (err) {
		console.error(`[proxy] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		if (err instanceof FetchError && err.status === 404) return json({ error: NOT_LOADED }, 404);
		return refusalOf(err);
	}
	const ask = ({ token, expires }: HeldToken) =>
		event.fetch(`${endpoint}/v1/chat/completions`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
			body: JSON.stringify({ messages: chat.messages, max_tokens: chat.max_tokens, temperature: chat.temperature, top_k: chat.top_k }),
			credentials: 'omit',
			redirect: 'error',
			signal: AbortSignal.any([event.request.signal, AbortSignal.timeout(Math.max(0, expires - Date.now()))])
		});
	const refusedToken = (res: Response) => res.status === 401 || res.status === 404;
	const unread = (res: Response) => res.body?.cancel().catch(() => undefined);
	let answered: Response;
	let text: string | null;
	try {
		answered = await ask(held);
		if (refusedToken(answered)) {
			tokens.delete(tokenKey(event, accountId, chat.order));
			if (held.kept) {
				await unread(answered);
				held = await tokenFor(event, accountId, chat.order);
				answered = await ask(held);
				if (refusedToken(answered)) tokens.delete(tokenKey(event, accountId, chat.order));
			}
		}
		if (refusedToken(answered)) {
			await unread(answered);
			return json({ error: answered.status === 404 ? NOT_READY : NOT_LOADED }, answered.status === 404 ? 409 : 404);
		}
		if (answered.status === 429) {
			await unread(answered);
			return json({ error: 'The model has carried all the traffic one load may. Unload it and load it again.' }, 429);
		}
		text = await textWithin(answered, REPLY_BYTES_MAX);
	} catch (err) {
		if (err instanceof FetchError) {
			console.error(`[proxy] ${event.url.pathname}: ${err.message}`);
			return err.status === 404 ? json({ error: NOT_LOADED }, 404) : refusalOf(err);
		}
		console.error(`[proxy] ${event.url.pathname}: the model's endpoint did not answer: ${err instanceof Error ? err.name : 'failed'}`);
		return json({ error: NO_ANSWER }, 504);
	}
	if (text === null) {
		console.error(`[proxy] ${event.url.pathname}: the model answered more than ${REPLY_BYTES_MAX} bytes`);
		return json({ error: 'The model answered more than one reply holds. Ask for less with Length.' }, 502);
	}
	if (!answered.ok) {
		console.error(`[proxy] ${event.url.pathname}: the model answered ${answered.status}`);
		const said = (() => {
			try {
				const message = (JSON.parse(text) as { error?: { message?: unknown } }).error?.message;
				return answered.status === 400 && typeof message === 'string' ? message.slice(0, 300) : null;
			} catch {
				return null;
			}
		})();
		return json({ error: said ? `The model refused the message: ${said}` : NO_ANSWER }, said ? 400 : 502);
	}
	let content: string | null = null;
	try {
		content = replyOf(JSON.parse(text));
	} catch {
		content = null;
	}
	if (content === null) return json({ error: 'The model answered, but not as a chat completion.' }, 502);
	return json({ content: cutText(content, CHAT_CONTENT_MAX) });
}
