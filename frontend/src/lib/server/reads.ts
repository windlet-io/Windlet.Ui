import type { RequestEvent } from '@sveltejs/kit';
import type { AccountModels, AccountNodes, AccountOrders, Cash, AccountOverview, AccountSettings, AccountView, JobLogs, Menu, JobOutput, JobStats, ModelKey, ModelResults, ModelServer, NodeDetail, NodeSettings, ObjectUrl, Order, OrderResults, OrderTemplate, Playground, RunsShort, Storage, SupportThread, TrainingRun, TrainingRuns, Usage, WorkspacePeople } from '#lib/apiTypes.js';
import { isNodeName, isOrderId } from '#lib/ids.js';
import { isModelResultsKey, isStorageKey } from '#lib/playground.js';
import { STORAGE_LIMIT, underOf } from '#lib/storage.js';
import { parseLogsQuery } from '#lib/jobLogs.js';
import { measuresFor } from '#lib/metrics.js';
import { loadableOf } from '#lib/models.js';
import { isModelPrefix, isModelTag, MODELS_PAGE } from '#lib/modelsPage.js';
import { PATH_MAX } from '#lib/outputFile.js';
import { resumeNamesOf, RUNS_READ, runsOf } from '#lib/resume.js';
import { OWN_ORDERS_READ } from '#lib/ownModels.js';
import { ownCandidates, ownRunsOf, RUNS_COMPARED_MAX, TRAINING_RUNS_LISTED } from '#lib/runs.js';
import { emptyUsage } from './empty';
import { mockAccount, mockBill, mockCash, mockJobLogs, mockJobOutput, mockJobStats, mockAccountModelResults, mockAccountModels, mockModelServers, mockOrderResults, mockNodeDetail, mockNodes, mockObjectUrl, mockOverview, mockPlayground, mockStorage, mockSupportThread } from './mockData';
import { ACCOUNT_BOUND, proxyQueries, proxyRead } from './proxy';
import { json } from './utils';

export const OVERVIEW_MENU_WAIT_MS = 2000;

export function menuWithin(reading: Promise<Menu>, ms: number): Promise<{ menu: Menu | null; unavailable: boolean }> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<{ menu: null; unavailable: true }>((resolve) => {
		timer = setTimeout(() => resolve({ menu: null, unavailable: true }), ms);
	});
	const read = reading.then(
		(menu) => ({ menu, unavailable: false }),
		(err: unknown) => {
			console.error(`[reads] get-menu: ${err instanceof Error ? err.message : String(err)}`);
			return { menu: null, unavailable: true };
		}
	);
	return Promise.race([read, late]).finally(() => clearTimeout(timer));
}

export function readOverview(event: RequestEvent): Promise<Response> {
	return proxyQueries<AccountOverview>(event, {
		read: async (run) => {
			const [orders, menu, templates, people, nodes] = await Promise.all([
				run<AccountOrders>('get-orders'),
				menuWithin(run<Menu>('get-menu'), OVERVIEW_MENU_WAIT_MS),
				run<{ templates: OrderTemplate[] }>('get-templates').catch(() => ({ templates: [] })),
				run<WorkspacePeople>('list-workspace-members').catch(() => ({ members: [] })),
				run<AccountNodes>('get-nodes').catch((err: unknown) => {
					console.error(`[reads] get-nodes: ${err instanceof Error ? err.message : String(err)}`);
					return null;
				})
			]);
			return { orders: orders.orders, menu: menu.menu, menuUnavailable: menu.unavailable, templates: templates.templates, members: people.members, nodes: nodes?.nodes ?? [], nodesUnavailable: nodes === null };
		},
		mock: () => mockOverview(),
		anonymous: { orders: [], menu: null, menuUnavailable: false, templates: [], members: [], nodes: [] }
	});
}

export const PLAYGROUND_STORAGE_LIMIT = 1000;

export function readPlayground(event: RequestEvent): Promise<Response> {
	return proxyQueries<Playground>(event, {
		read: async (run) => {
			const offered = run<{ templates: OrderTemplate[] }>('get-templates').then(async (templates) => {
				const names = resumeNamesOf(templates.templates);
				const asked = names.names.length > 0;
				const [storage, orders] = await Promise.all([
					run<Storage>('get-storage', { limit: String(PLAYGROUND_STORAGE_LIMIT), ...(asked ? { files_named: names.names.join(',') } : {}) }).catch((err: unknown) => {
						console.error(`[proxy] ${event.url.pathname}: get-storage did not answer, so every file is sent again and no earlier run is offered: ${err instanceof Error ? err.message : String(err)}`);
						return null;
					}),
					asked
						? run<AccountOrders>('get-orders', { limit: String(RUNS_READ) }).catch((err: unknown) => {
								console.error(`[proxy] ${event.url.pathname}: get-orders did not answer, so no earlier run is offered: ${err instanceof Error ? err.message : String(err)}`);
								return null;
							})
						: null
				]);
				const unread = storage === null || orders === null;
				const found = !asked || unread ? { runs: [], whole: !asked, unlisted: false } : runsOf(orders.orders, storage.outputs ?? [], names.names);
				const cut = asked && (names.cut || (orders?.orders.length ?? 0) >= RUNS_READ || (storage?.outputs?.length ?? 0) >= PLAYGROUND_STORAGE_LIMIT);
				const runsShort: RunsShort = !asked ? null : unread ? 'unread' : found.unlisted ? 'unlisted' : cut || !found.whole ? 'newest' : null;
				return { templates: templates.templates, storage, runs: found.runs, runsShort };
			});
			const [{ templates, storage, runs, runsShort }, menu] = await Promise.all([offered, menuWithin(run<Menu>('get-menu'), OVERVIEW_MENU_WAIT_MS)]);
			return { templates, storage, menu: menu.menu, menuUnavailable: menu.unavailable, runs, runsShort };
		},
		mock: () => mockPlayground(),
		anonymous: { templates: [], storage: null, menu: null, menuUnavailable: false, runs: [], runsShort: null }
	});
}

export function readStorage(event: RequestEvent): Promise<Response> {
	const under = underOf(event.url.searchParams.get('under'));
	return proxyRead<Storage>(event, { query: 'get-storage', params: { limit: String(STORAGE_LIMIT), prefix: under ?? undefined }, mock: () => mockStorage(), anonymous: ACCOUNT_BOUND });
}

export function readObjectUrl(event: RequestEvent): Promise<Response> {
	const key = event.url.searchParams.get('key') ?? '';
	if (!isStorageKey(key) && !isModelResultsKey(key)) return Promise.resolve(json({ error: 'Not found.' }, 404));
	return proxyRead<ObjectUrl>(event, { query: 'get-object-url', params: { key }, mock: () => mockObjectUrl(key), anonymous: ACCOUNT_BOUND });
}

export function readBill(event: RequestEvent): Promise<Response> {
	const search = event.url.searchParams;
	return proxyRead<Usage>(event, {
		query: 'get-usage',
		params: { from: search.get('from') ?? undefined, to: search.get('to') ?? undefined },
		mock: () => mockBill(Date.now(), search.get('from')),
		anonymous: emptyUsage()
	});
}

export function readCash(event: RequestEvent): Promise<Response> {
	return proxyRead<Cash>(event, { query: 'get-cash', mock: () => mockCash(), anonymous: ACCOUNT_BOUND });
}

export function readSupport(event: RequestEvent): Promise<Response> {
	return proxyRead<SupportThread>(event, { query: 'get-support-thread', mock: () => mockSupportThread(), anonymous: ACCOUNT_BOUND });
}

export function readNodes(event: RequestEvent): Promise<Response> {
	return proxyRead<AccountNodes>(event, { query: 'get-nodes', mock: () => mockNodes(), anonymous: { nodes: [] } });
}

export async function readNode(event: RequestEvent): Promise<Response> {
	const name = event.params.id;
	if (!isNodeName(name)) return json({ error: 'Not found.' }, 404);
	return proxyQueries<NodeDetail>(event, {
		read: async (run) => {
			const [detail, settings] = await Promise.all([
				run<NodeDetail>('get-node', { node: name }),
				run<NodeSettings>('get-node-settings', { node: name }).catch((err: unknown) => {
					console.error(`[proxy] ${event.url.pathname}: get-node-settings did not answer, so the node's settings are left out: ${err instanceof Error ? err.message : String(err)}`);
					return null;
				})
			]);
			return { ...detail, settings };
		},
		mock: () => mockNodeDetail(name),
		anonymous: ACCOUNT_BOUND
	});
}

export async function readJob(event: RequestEvent): Promise<Response> {
	const order = event.params.order;
	if (!isOrderId(order)) return json({ error: 'Not found.' }, 404);
	return proxyQueries<JobStats>(event, {
		read: async (run) => {
			const [read, catalogue] = await Promise.all([run<JobStats>('get-job-stats', { order }), run<{ templates: OrderTemplate[] }>('get-templates').catch(() => ({ templates: [] }))]);
			const measures = measuresFor(read.order.image, catalogue.templates);
			const stats = measures.length > 0 ? { ...read, measures } : read;
			if (stats.order.phase !== 'queued') return stats;
			const one = await run<{ order: Order }>('get-order', { order }).catch((err: unknown) => {
				console.error(`[proxy] ${event.url.pathname}: get-order did not answer, so what the queued order waits for is left out: ${err instanceof Error ? err.message : String(err)}`);
				return null;
			});
			return { ...stats, order: { ...stats.order, waits_for: one?.order.waits_for ?? null } };
		},
		mock: () => mockJobStats(order),
		anonymous: ACCOUNT_BOUND
	});
}

export async function readJobLogs(event: RequestEvent): Promise<Response> {
	const order = event.params.order;
	if (!isOrderId(order)) return json({ error: 'Not found.' }, 404);
	const page = parseLogsQuery(event.url.searchParams);
	if (typeof page === 'string') return json({ error: page }, 400);
	return proxyRead<JobLogs>(event, {
		query: 'get-job-logs',
		params: { order, ...page },
		mock: () => mockJobLogs(order, { after: Number(page.after), fromEnd: page.from === 'end', limit: Number(page.limit) }),
		anonymous: ACCOUNT_BOUND,
		timeoutMs: (Number(page.wait_seconds) + 10) * 1000
	});
}

export async function readJobTraining(event: RequestEvent): Promise<Response> {
	const order = event.params.order;
	if (!isOrderId(order)) return json({ error: 'Not found.' }, 404);
	const page = parseLogsQuery(event.url.searchParams);
	if (typeof page === 'string') return json({ error: page }, 400);
	return proxyRead<JobLogs>(event, {
		query: 'get-job-training',
		params: { order, after: page.after, limit: page.limit },
		mock: () => ({ order, lines: [], next: Number(page.after), complete: true, dropped_bytes: 0, kept_until: null }),
		anonymous: ACCOUNT_BOUND
	});
}

export async function readJobOutput(event: RequestEvent): Promise<Response> {
	const order = event.params.order;
	if (!isOrderId(order)) return json({ error: 'Not found.' }, 404);
	const path = event.url.searchParams.get('path');
	if (path !== null && (path.length === 0 || path.length > PATH_MAX)) return json({ error: `path names one file of the output, 1 to ${PATH_MAX} characters.` }, 400);
	if (path !== null) return proxyRead<JobOutput>(event, { query: 'get-job-output', params: { order, path }, mock: () => null, anonymous: ACCOUNT_BOUND });
	return proxyQueries<JobOutput>(event, {
		read: async (run) => {
			const [output, templates] = await Promise.all([run<JobOutput>('get-job-output', { order }), run<{ servers?: ModelServer[] }>('get-templates').catch(() => ({ servers: [] }))]);
			return { ...output, loadable: loadableOf(templates.servers ?? [], output.files) };
		},
		mock: () => {
			const output = mockJobOutput(order);
			return output && { ...output, loadable: loadableOf(mockModelServers(), output.files) };
		},
		anonymous: ACCOUNT_BOUND
	});
}

export function readOrderResults(event: RequestEvent): Promise<Response> {
	const order = event.params.order;
	if (!isOrderId(order)) return Promise.resolve(json({ error: 'Not found.' }, 404));
	return proxyRead<OrderResults>(event, { query: 'get-order-results', params: { order }, mock: () => mockOrderResults(order), anonymous: ACCOUNT_BOUND });
}

export function readAccount(event: RequestEvent): Promise<Response> {
	return proxyQueries<AccountView>(event, {
		read: async (run) => {
			const [account, settings, modelKeys] = await Promise.all([
				run<AccountView>('get-account'),
				run<AccountSettings>('get-settings').catch(() => null),
				run<{ keys: ModelKey[] }>('get-model-keys').catch(() => null)
			]);
			return { ...account, settings: settings?.settings ?? null, model_keys: modelKeys?.keys ?? null };
		},
		mock: (accountId) => mockAccount(accountId),
		anonymous: ACCOUNT_BOUND
	});
}

export function readTrainingRuns(event: RequestEvent): Promise<Response> {
	return proxyQueries<TrainingRuns>(event, {
		read: async (run) => {
			const offered = await run<{ templates?: OrderTemplate[]; servers?: { image: string }[]; scorers?: { image: string }[] }>('get-templates');
			const templates = (offered.templates ?? []).filter((t) => (t.measures?.length ?? 0) > 0).map((t) => ({ name: t.name, title: t.title, measures: t.measures ?? [] }));
			const catalogued = [...(offered.templates ?? []), ...(offered.servers ?? []), ...(offered.scorers ?? [])].flatMap((t) => (t.image ? [t.image] : []));
			const ownRuns = async () => {
				const listed = (await run<AccountOrders>('get-orders', { limit: String(OWN_ORDERS_READ) })).orders;
				const candidates = ownCandidates(listed, catalogued);
				const ids = candidates.orders.map((o) => o.order);
				const batches = Array.from({ length: Math.ceil(ids.length / RUNS_COMPARED_MAX) }, (_, i) => ids.slice(i * RUNS_COMPARED_MAX, (i + 1) * RUNS_COMPARED_MAX));
				const read = await Promise.all(batches.map((b) => run<{ runs?: TrainingRun[] }>('get-training-runs', { orders: b.join(',') })));
				const own = ownRunsOf(read.flatMap((r) => r.runs ?? []), candidates.orders);
				return { runs: own.runs, groups: own.groups, incomplete: own.dropped || candidates.cut || listed.length >= OWN_ORDERS_READ };
			};
			const [runs, own] = await Promise.all([
				Promise.all(templates.map((t) => run<{ runs?: TrainingRun[] }>('get-training-runs', { template: t.name, limit: String(TRAINING_RUNS_LISTED) }))),
				ownRuns().catch((err: unknown) => {
					console.error(`[proxy] ${event.url.pathname}: your own images' runs could not be read, so only the templates' are shown: ${err instanceof Error ? err.message : String(err)}`);
					return { runs: [], groups: [], incomplete: true };
				})
			]);
			return { runs: [...runs.flatMap((r) => r.runs ?? []), ...own.runs], templates: [...templates, ...own.groups.map((g) => ({ ...g, measures: [] }))], incomplete: own.incomplete };
		},
		mock: () => ({ runs: [], templates: [] }),
		anonymous: ACCOUNT_BOUND
	});
}

const AFTER_MAX = 1200;

export function readModels(event: RequestEvent): Promise<Response> {
	const search = event.url.searchParams;
	const model = search.get('model');
	if (model !== null) {
		if (!isModelPrefix(model)) return Promise.resolve(json({ error: 'model is one of your models, as Models lists it.' }, 400));
		return proxyRead<ModelResults>(event, { query: 'get-model-results', params: { model }, mock: () => mockAccountModelResults(model), anonymous: ACCOUNT_BOUND });
	}
	const tag = search.get('tag');
	const after = search.get('after');
	if (tag !== null && !isModelTag(tag)) return Promise.resolve(json({ error: 'tag is 1 to 32 of a-z, 0-9, ".", "_" and "-".' }, 400));
	if (after !== null && (after.length === 0 || after.length > AFTER_MAX)) return Promise.resolve(json({ error: 'after is the next of the page before.' }, 400));
	return proxyRead<AccountModels>(event, {
		query: 'get-models',
		params: { limit: String(MODELS_PAGE), tag: tag ?? undefined, after: after ?? undefined },
		mock: () => mockAccountModels(tag, after),
		anonymous: ACCOUNT_BOUND
	});
}
