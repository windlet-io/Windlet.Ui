import type {
	AccountModel,
	AccountModels,
	ModelResults,
	Cash,
	ObjectUrl,
	SupportThread,
	AccountKey,
	AccountOverview,
	AccountOrders,
	AccountSetting,
	AccountView,
	AccountNodes,
	AgentKeyIssued,
	CommandAccepted,
	CommandAnswered,
	EarlierRun,
	IssuedKey,
	Menu,
	JobLogLine,
	JobLogs,
	JobOutput,
	OutputState,
	JobStats,
	JobStatsPoint,
	Models,
	ModelServer,
	Node,
	NodeDetail,
	NodeKeyIssued,
	Order,
	OrderBilled,
	OrderResults,
	OrderTemplate,
	OwnModel,
	Playground,
	Storage,
	UploadPlan,
	Registration,
	Usage,
	UsageJob,
	Workload
} from '#lib/apiTypes.js';
import { METRICS_PREFIX } from '#lib/metrics.js';
import { formatUserCode } from '#lib/activation.js';
import {
	MOCK_ACCOUNT_ID,
	MOCK_AGENT_LABEL,
	MOCK_CLOUD,
	MOCK_CONNECTION,
	MOCK_CURRENCY,
	MOCK_DRIVER,
	MOCK_NODE,
	MOCK_REGISTRATION_ID,
	MOCK_RETIRED_NODE,
	MOCK_USER_CODE,
	GIB,
	mockHostCpu,
	mockRtx5090,
	mockSizePrice
} from '#lib/mockFixtures.js';
import { baseName, type ChatMessage, isOrderOutput, modelsOfOrder, modelsOfStorage } from '#lib/models.js';
import { showsUnder } from '#lib/modelsPage.js';
import { sumByCurrency } from '#lib/numbers.js';
import { NOT_BILLED } from '#lib/phases.js';
import { outputKeyOf, resumeNamesOf } from '#lib/resume.js';

export { isMockMode } from './utils';

export const MOCK_USER = { accountId: MOCK_ACCOUNT_ID, userEmail: '' };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WINDOW_DAYS = 7;

const iso = (t: number) => new Date(t).toISOString();
const round = (x: number, p: number) => Math.round(x * 10 ** p) / 10 ** p;

function windowFrom(now: number): number {
	return Math.floor(now / DAY) * DAY - WINDOW_DAYS * DAY;
}

type Outcome = 'finished' | 'failed' | 'stopped' | 'lost';

interface Run {
	job: string;
	order: string;
	holder: string;
	size: string;
	from: number;
	to: number | null;
	outcome: Outcome | null;
	priceCut?: { at: number; price: number };
}

const MOCK_DEADLINE_SECONDS = 4 * 3600;

const REASON: Record<Outcome, string | null> = {
	finished: null,
	failed: 'the container exited with code 137: out of host memory',
	stopped: 'stopped by its account',
	lost: 'the node stopped answering'
};

function runsOnNode(now: number): Run[] {
	const start = windowFrom(now);
	const plan: [number, number, number, string, string][] = [
		[0, 9, 4.5, 'large', '4e1b7c02'],
		[1, 8, 11, 'large', '4e1b7c02'],
		[2, 10, 2, 'small', '17f3a9c0'],
		[3, 9, 12.5, 'large', '4e1b7c02'],
		[4, 16, 5, 'medium', '52d04e1b'],
		[5, 14, 9, 'large', '9a20d5f6'],
		[6, 17, 4, 'medium', '17f3a9c0']
	];
	return plan.map(([day, hour, hours, size, holder], i) => {
		const from = start + day * DAY + hour * HOUR;
		const n = String(i + 1).padStart(4, '0');
		return {
			job: `j-${n}`,
			order: `o-${n}`,
			holder,
			size,
			from,
			to: from + hours * HOUR,
			outcome: i === 2 ? 'failed' : i === 4 ? 'lost' : 'finished'
		};
	});
}

const PLACED_RUN = 6 * MINUTE;
const placed = new Map<string, number>();

function placedRuns(now: number): Run[] {
	return [...placed].map(([order, from]) => {
		const ended = now - from >= PLACED_RUN;
		return { job: order, order, holder: 'self', size: 'medium', from, to: ended ? from + PLACED_RUN : null, outcome: ended ? 'finished' : null };
	});
}

const stoppedOwn = new Map<string, number>();

function stoppedAsAsked(run: Run): Run {
	const at = stoppedOwn.get(run.order);
	if (at === undefined || (run.to !== null && run.to <= at)) return run;
	return { ...run, to: Math.max(at, run.from), outcome: 'stopped' };
}

function ownRuns(now: number): Run[] {
	return ownRunsAsPlaced(now).map(stoppedAsAsked);
}

function ownRunsAsPlaced(now: number): Run[] {
	const start = windowFrom(now);
	return [
		...placedRuns(now),
		{ job: 'j-0901', order: 'o-0901', holder: 'self', size: 'medium', from: start + 2 * DAY + 20 * HOUR, to: start + 2 * DAY + 22.5 * HOUR, outcome: 'finished' },
		{
			job: 'j-0902',
			order: 'o-0902',
			holder: 'self',
			size: 'large',
			from: start + 4 * DAY + 9 * HOUR,
			to: start + 4 * DAY + 15 * HOUR,
			outcome: 'finished',
			priceCut: { at: start + 4 * DAY + 12 * HOUR, price: 0.00017 }
		},
		{ job: 'j-0903', order: 'o-0903', holder: 'self', size: 'small', from: start + 5 * DAY + 13 * HOUR, to: start + 5 * DAY + 13.75 * HOUR, outcome: 'stopped' },
		{ job: 'j-0904', order: 'o-0904', holder: 'self', size: 'medium', from: now - 20 * MINUTE, to: null, outcome: null }
	];
}

function orderOf(run: Run): Order {
	return {
		job: run.job,
		order: run.order,
		cloud: MOCK_CLOUD,
		size: run.size,
		phase: run.outcome ? 'ended' : 'running',
		attempt: 1,
		queued_at: iso(run.from - 40_000),
		started_at: iso(run.from),
		ended_at: run.to === null ? null : iso(run.to),
		outcome: run.outcome,
		reason: run.outcome === 'lost' ? `${REASON.lost}; ${NOT_BILLED}` : run.outcome ? REASON[run.outcome] : null,
		deadline_seconds: run.holder === 'self' ? MOCK_DEADLINE_SECONDS : null,
		receipt: { size: run.size, price_per_second: mockSizePrice(run.size), currency: MOCK_CURRENCY },
		output_state: outputStateOf(run),
		results_set_at: setResults.get(run.order)?.at ?? null,
		results_bytes: setResults.has(run.order) ? new TextEncoder().encode(setResults.get(run.order)!.markdown).length : null,
		billed: billedOf(run)
	};
}

const OUTPUT_FAILED = 'The node could not upload the output: the store refused its parts for 30 minutes.';

function outputStateOf(run: Run): OutputState {
	if (run.holder !== 'self' || run.to === null || run.outcome === null || run.outcome === 'lost') return 'none';
	if (forgotten.has(run.order)) return 'forgotten';
	return run.order === 'o-0903' ? 'failed' : 'stored';
}

function billedOf(run: Run): OrderBilled | null {
	if (run.to === null || run.outcome === null) return null;
	const usage = usageJobOf(run, run.to);
	return { seconds: Math.round(usage.seconds), cost: usage.cost, cause: usage.cause ?? 'job' };
}

function workloadOf(run: Run): Workload {
	const order = orderOf(run);
	return run.holder === 'self' ? { ...order, node: MOCK_NODE, device: 'gpu-0', holder: run.holder } : { ...order, image: null, output_state: null, node: MOCK_NODE, device: 'gpu-0', holder: run.holder };
}

function usageJobOf(run: Run, now: number): UsageJob {
	const price = mockSizePrice(run.size);
	const to = run.to ?? now;
	const cuts = run.priceCut
		? [
				{ from: run.from, to: run.priceCut.at, price },
				{ from: run.priceCut.at, to, price: run.priceCut.price }
			]
		: [{ from: run.from, to, price }];
	const notBilled = run.outcome === 'lost';
	const intervals = cuts.map((c) => {
		const seconds = notBilled ? 0 : (c.to - c.from) / 1000;
		return { from: iso(c.from), to: iso(c.to), seconds, price_per_second: c.price, factor: 1, cost: round(seconds * c.price, 6) };
	});
	const seconds = intervals.reduce((s, i) => s + i.seconds, 0);
	const last = cuts[cuts.length - 1]!;
	return {
		job: run.job,
		order: run.order,
		cloud: MOCK_CLOUD,
		peer: null,
		size: run.size,
		currency: MOCK_CURRENCY,
		started: iso(run.from),
		ended: run.to === null ? null : iso(run.to),
		running: run.to === null,
		end_inferred: run.outcome === 'lost',
		cause: run.to === null ? null : notBilled ? 'node' : run.outcome === 'stopped' ? 'client' : 'job',
		seconds,
		factor: 1,
		cost: round(
			intervals.reduce((s, i) => s + i.cost, 0),
			6
		),
		held: run.to === null ? round(Math.max(0, MOCK_DEADLINE_SECONDS - seconds) * last.price, 6) : 0,
		intervals
	};
}

export function mockMenu(): Menu {
	return {
		cloud: MOCK_CLOUD,
		charged: true,
		currency: MOCK_CURRENCY,
		own_models: [mockOwnModel()]
	};
}

export function mockNode(now = Date.now()): Node {
	return {
		name: MOCK_NODE,
		state: 'registered',
		status: 'open',
		driver: MOCK_DRIVER,
		registered_at: iso(windowFrom(now) - 3 * DAY),
		observed_at: iso(now - HOUR),
		devices: [mockRtx5090(), mockHostCpu()],
		host_memory_bytes: 32 * GIB
	};
}

const addedNodes = new Map<string, number>();
const nodeKeys = new Map<string, number | null>();

function addedNode(name: string, at: number): Node {
	return { name, state: 'registered', status: 'open', driver: null, registered_at: iso(at), observed_at: null, devices: [] };
}

function retiredNode(now: number): Node {
	return { name: MOCK_RETIRED_NODE, state: 'lost', status: 'retired', driver: MOCK_DRIVER, registered_at: iso(windowFrom(now) - 9 * DAY), observed_at: iso(windowFrom(now) - 6 * DAY), devices: [] };
}

function allNodes(now: number): Node[] {
	return [mockNode(now), ...[...addedNodes].map(([name, at]) => addedNode(name, at)), retiredNode(now)];
}

export function mockNodes(now = Date.now()): AccountNodes {
	return { nodes: allNodes(now) };
}

export function mockNodeDetail(name: string, now = Date.now()): NodeDetail | null {
	const added = addedNodes.get(name);
	if (added !== undefined) return { node: addedNode(name, added), workloads: [] };
	if (name === MOCK_RETIRED_NODE) return { node: retiredNode(now), workloads: [] };
	if (name !== MOCK_NODE) return null;
	const workloads = [...runsOnNode(now), ...ownRuns(now)].map(workloadOf).sort((a, b) => b.queued_at.localeCompare(a.queued_at));
	return { node: mockNode(now), workloads };
}

export function mockOrders(now = Date.now()): AccountOrders {
	return { orders: ownRuns(now).map(orderOf).reverse() };
}

export function mockCash(): Cash {
	return { currency: 'EUR', balance: 25_000_000, available: 25_000_000, changed_at: '2026-10-20T09:00:00.000Z' };
}

export function mockSupportThread(): SupportThread {
	return {
		messages: [
			{ id: 'b3a1c4e0-0000-4000-8000-000000000001', author: 'user', message: 'My order stayed queued for an hour. Is something wrong?', page: '/accounts/current', at: '2026-10-20T09:00:00.000Z' },
			{ id: 'b3a1c4e0-0000-4000-8000-000000000002', author: 'support', message: 'Every small card was taken this morning. It has started now.', page: null, at: '2026-10-20T09:20:00.000Z' }
		],
		last_message_at: '2026-10-20T09:20:00.000Z',
		last_author: 'support'
	};
}

export function mockBill(now = Date.now(), from: string | null = null): Usage {
	const jobs = ownRuns(now).map((r) => usageJobOf(r, now));
	const spent = round(
		jobs.reduce((s, j) => s + j.cost, 0),
		6
	);
	return {
		from: windowOf(now, from) === null ? iso(windowFrom(now)) : from,
		to: iso(now),
		jobs,
		totals: sumByCurrency(jobs),
		...mockCardUse(jobs, now, from),
		cap: {
			amount: 50,
			currency: MOCK_CURRENCY,
			spent,
			held: round(
				jobs.reduce((s, j) => s + j.held, 0),
				6
			)
		}
	};
}

function windowOf(now: number, asked: string | null): number | null {
	const parsed = asked === null ? NaN : Date.parse(asked);
	return Number.isNaN(parsed) || parsed >= now ? null : parsed;
}

function mockCardUse(jobs: UsageJob[], now: number, asked: string | null): Pick<Usage, 'window_seconds' | 'nodes' | 'members'> {
	const asks = windowOf(now, asked);
	const from = asks ?? windowFrom(now);
	const window = (now - from) / 1000;
	const within = (r: Run) => Math.max(0, (Math.min(r.to ?? now, now) - Math.max(r.from, from)) / 1000);
	const seconds = [...runsOnNode(now), ...ownRuns(now)].reduce((s, r) => s + within(r), 0);
	const ran = jobs.filter((j) => (j.ended === null ? now : Date.parse(j.ended)) > from);
	return {
		window_seconds: asks === null ? null : window,
		nodes: asks === null ? null : [{ node: MOCK_NODE, seconds, gpus: [{ device: 'gpu-0', model: mockRtx5090().name, seconds, busy_share: seconds / window }] }],
		members: [
			{
				member_id: MOCK_ACCOUNT_ID,
				email: 'person@example.test',
				kind: 'person',
				seconds: ownRuns(now)
					.filter((r) => r.outcome !== 'lost')
					.reduce((s, r) => s + within(r), 0),
				cost: round(
					ran.reduce((s, j) => s + j.cost, 0),
					6
				),
				jobs: ran.length
			}
		]
	};
}

const LOG_CHUNKS: Record<string, number> = { 'o-0901': 1200, 'o-0902': 3000, 'o-0903': 240 };
const METRIC_ORDERS = new Set(['o-0901', 'o-0904']);
const METRIC_EVERY = 20;
const STEPS_PER_CHUNK = 5;

function metricText(seq: number, stepsPerChunk = STEPS_PER_CHUNK): string {
	const step = seq * stepsPerChunk;
	const loss = round(4.2 / (1 + step / 400) + 0.9, 4);
	const val = round(4.3 / (1 + step / 400) + 1.0 + Math.max(0, (step - 3000) / 6000), 4);
	return `${METRICS_PREFIX}${JSON.stringify({ step, loss, val_loss: val, lr: round(0.001 * Math.min(1, (step + 100) / 500), 6) })}\n`;
}
const LIVE_CHUNKS = 600;
const LOGS_AFTER_END = 5 * MINUTE;
const LOGS_DAYS = 7;
let liveBase: number | null = null;

function ownRun(order: string, now: number): Run | null {
	return ownRuns(now).find((r) => r.order === order) ?? null;
}

const PLACED_CHUNK_MS = 2000;
const PLACED_STEPS_PER_CHUNK = 50;

function placedChunksOf(run: Run, now: number): JobLogLine[] {
	const to = run.to ?? now;
	const count = Math.max(1, Math.floor((to - run.from) / PLACED_CHUNK_MS) + 1);
	return Array.from({ length: count }, (_, seq) => {
		const last = run.outcome === 'finished' && seq === count - 1;
		const text = last ? 'done\n' : seq % 2 === 0 ? metricText(seq, PLACED_STEPS_PER_CHUNK) : `step ${seq * PLACED_STEPS_PER_CHUNK}\n`;
		return { seq, stream: 'out', at: iso(run.from + seq * PLACED_CHUNK_MS), text };
	});
}

function chunksOf(run: Run, now: number): JobLogLine[] {
	if (placed.has(run.order)) return placedChunksOf(run, now);
	const live = run.to === null;
	if (live) liveBase ??= now;
	const count = live ? LIVE_CHUNKS + Math.max(0, Math.floor((now - (liveBase ?? now)) / 2000)) : (LOG_CHUNKS[run.order] ?? 100);
	const to = run.to ?? now;
	const step = (to - run.from) / Math.max(1, count);
	return Array.from({ length: count }, (_, seq) => {
		const last = run.outcome === 'finished' && seq === count - 1;
		const err = !last && seq % 37 === 5;
		const metric = !last && !err && METRIC_ORDERS.has(run.order) && seq % METRIC_EVERY === 0;
		const text = last ? 'done\n' : err ? `warning: step ${seq} took longer than its budget\n` : metric ? metricText(seq) : `step ${seq}: loss ${round(2.4 / (1 + seq / 150), 4)}\n`;
		return { seq, stream: err ? 'err' : 'out', at: iso(run.from + seq * step), text };
	});
}

export function mockJobLogs(order: string, page: { after: number; fromEnd: boolean; limit: number }, now = Date.now()): JobLogs | null {
	const run = ownRun(order, now);
	if (!run) return null;
	const all = chunksOf(run, now);
	const lines = page.fromEnd ? all.slice(-page.limit) : all.filter((l) => l.seq > page.after).slice(0, page.limit);
	const landed = run.outcome === 'finished';
	return {
		order,
		lines,
		next: lines.at(-1)?.seq ?? page.after,
		complete: (landed || (run.to !== null && now - run.to > LOGS_AFTER_END)) && (page.fromEnd || lines.length < page.limit),
		dropped_bytes: order === 'o-0902' ? 4096 : 0,
		kept_until: iso(run.from + LOGS_DAYS * DAY)
	};
}

const MOCK_FILES: Record<string, { path: string; bytes: number }[]> = {
	'o-0901': [
		{ path: 'checkpoint.pt', bytes: 40_812_211 },
		{ path: 'last.pt', bytes: 122_436_633 },
		{ path: 'losses.json', bytes: 18_442 },
		{ path: 'sample.txt', bytes: 2_048 }
	],
	'o-0902': [{ path: 'model/weights.safetensors', bytes: 1_204_118_528 }, { path: 'model/config.json', bytes: 912 }, { path: 'results.md', bytes: 301_122 }]
};

const MOCK_UNREAD: Record<string, string> = { 'o-0902': 'its results.md is 301122 bytes, over 256 KiB (262144 bytes)' };

const MOCK_RESULTS: Record<string, string> = {
	'o-0901':
		'## What it found\n\nThe validation loss bottomed out at **1.42** at step 2,400, then rose: keep `checkpoint.pt`, not `last.pt`.\n\n| checkpoint | step | val loss |\n| --- | ---: | ---: |\n| checkpoint.pt | 2,400 | 1.42 |\n| last.pt | 3,000 | 1.47 |\n\n![Loss by step](loss.png)\n\nNext: a lower learning rate, as in [the guide](https://windlet.io/guides).\n'
};

const setResults = new Map<string, { markdown: string; at: string }>();

export function mockOrderResults(order: string, now = Date.now()): OrderResults | null {
	if (!ownRun(order, now)) return null;
	const set = setResults.get(order);
	if (set) return { order, source: 'set', markdown: set.markdown, set_at: set.at, unread: null };
	const run = mockJobOutput(order, now)?.state === 'stored' ? (MOCK_RESULTS[order] ?? null) : null;
	return { order, source: run === null ? null : 'run', markdown: run, set_at: null, unread: run === null ? (MOCK_UNREAD[order] ?? null) : null };
}

export function mockSetOrderResults(order: string, markdown: string, correlationId: string, now = Date.now()): { id: string; correlationId: string } | string {
	const run = ownRun(order, now);
	if (!run) return 'No such order on this account.';
	if (run.to === null) return 'Order: results are set on an order that has ended.';
	if (markdown.length === 0) setResults.delete(order);
	else setResults.set(order, { markdown, at: iso(now) });
	return { id: correlationId, correlationId };
}

const PLACED_FILES = [
	{ path: 'checkpoint.pt', bytes: 43_113_013 },
	{ path: 'last.pt', bytes: 129_339_039 },
	{ path: 'losses.json', bytes: 6_115 }
];

export function mockJobOutput(order: string, now = Date.now()): JobOutput | null {
	const run = ownRun(order, now);
	if (!run) return null;
	const state = outputStateOf(run);
	const files = state === 'stored' ? (MOCK_FILES[order] ?? (placed.has(order) ? PLACED_FILES : [])) : [];
	const bytes = state === 'stored' ? files.reduce((n, f) => n + f.bytes, 0) : null;
	return {
		order,
		state,
		bytes,
		files,
		files_truncated: false,
		reason: state === 'failed' ? OUTPUT_FAILED : null,
		...(state === 'stored' ? { url: `data:application/gzip;base64,${btoa('mock output of ' + order)}`, url_expires_at: iso(now + 15 * MINUTE) } : {})
	};
}

function spreadOf(values: (number | null)[]): { avg: number | null; max: number | null } {
	const read = values.filter((v): v is number => v !== null);
	if (read.length === 0) return { avg: null, max: null };
	return { avg: round(read.reduce((a, b) => a + b, 0) / read.length, 2), max: Math.max(...read) };
}

export function mockJobStats(order: string, now = Date.now()): JobStats | null {
	const run = ownRun(order, now);
	if (!run) return null;
	const job = usageJobOf(run, now);
	const to = run.to ?? now;
	const windowSeconds = (to - run.from) / 1000;
	const interval = Math.max(5, Math.ceil(windowSeconds / 120));
	const total = mockRtx5090().memory.total_bytes;
	const series: JobStatsPoint[] = [];
	for (let i = 0, t = run.from; t < to; i++, t += interval * 1000) {
		const warm = 1 - Math.exp(-i / 10);
		series.push({
			at: iso(t),
			utilisation_pct: round(Math.min(100, 70 * warm + 22 * Math.abs(Math.sin(i / 7))), 1),
			memory_used_bytes: Math.round(total * (0.2 + 0.45 * warm + 0.05 * Math.sin(i / 11))),
			power_w: round(90 + 380 * warm * (0.8 + 0.2 * Math.sin(i / 7)), 1),
			temperature_c: round(38 + 30 * warm, 1)
		});
	}
	const power = spreadOf(series.map((p) => p.power_w));
	return {
		order: orderOf(run),
		run_seconds: job.seconds,
		billed_seconds: job.seconds,
		cost: job.cost,
		currency: job.currency,
		readings_kept: Math.max(1, Math.floor(windowSeconds / 5)),
		interval_seconds: interval,
		summary: {
			utilisation_pct: spreadOf(series.map((p) => p.utilisation_pct)),
			memory_used_bytes: spreadOf(series.map((p) => p.memory_used_bytes)),
			memory_total_bytes: total,
			power_w: power,
			temperature_c: { max: spreadOf(series.map((p) => p.temperature_c)).max },
			energy_j: power.avg === null ? null : Math.round(power.avg * windowSeconds)
		},
		series
	};
}

export function mockTemplates(): OrderTemplate[] {
	return [
		{ name: 'hello', title: 'Hello test', description: 'Prints hello and ends.', image: 'busybox', args: ['echo', 'hello'], deadline_seconds: 300, memory_bytes: null, arguments: [] },
		{
			name: 'couch',
			title: 'Train a small GPT from scratch',
			description:
				"Trains couch, a small character-level GPT, from random weights on a text you give it, Shakespeare to start. Every 100 steps it prints its training and validation loss and a sample of what it writes, charted live in the order's Training tab; run it long and the validation loss turns up while the training loss keeps falling, which is overfitting: Dropout and Weight decay hold that off, and with Patience it ends itself once its validation loss has stopped falling, saying so in its last lines. It keeps the weights of its lowest validation loss in /output as a checkpoint. On an RTX 5090 a step takes about 0.09 s, so 5,000 steps take about 8 minutes and 30,000 about 46; it stops at two hours, room for a card half as fast. It can continue an earlier couch run from that order's output: it keeps the run's weights, the optimiser's state and the step it reached, and Training steps is the total, not the steps added: to add 5,000 steps to a run of 5,000, set Training steps to 10,000, and it must be more than the steps the run reached. Give it the same text, learning rate and warm-up to follow the run's schedule; Dropout, Weight decay and Patience are what this order sets, not the run's, so set them as the run had them to carry on as it was. A run stopped part way and continued with the same Training steps ends as one run would; a run that reached its last step and is continued to more climbs back up the learning rate's curve, so it ends elsewhere. Needs a driver that supports CUDA 13.",
			image: 'registry.windlet.io/playground/gpt@sha256:fbe1ebdbae32c98dda8c006f9b625d3dbd5e553250a8ccc07b73f10093520cba',
			args: ['--input-data-path', '/input/shakespeare.txt', '--output-dir', '/output', '--max-steps', '5000', '--learning-rate', '0.001', '--warm-up-steps', '100', '--dropout', '0.2', '--weight-decay', '0.1', '--patience', '5'],
			deadline_seconds: 7200,
			disk_bytes: 2147483648,
			memory_bytes: null,
			contract: '1.0',
			resume: ['--resume', '{dir}'],
			resume_file: 'last.pt',
			measures: [
				{ name: 'loss', title: 'Error on the text it trains on', description: "How far its next character is from the text's, on the text it trains on: it should fall, fast at first. Far under the held-back error means it is learning its text by heart.", better: 'lower' },
				{ name: 'val_loss', title: 'Error on the held-back text', description: 'The same error on text it never trains on, which says whether it learned to write like the text: the chart marks its lowest step as best.', better: 'lower' },
				{ name: 'lr', title: 'Learning rate', description: 'A setting, not a result: how far each step may move the model.', better: null }
			],
			arguments: [
				{ flag: '--max-steps', title: 'Training steps', description: 'How many steps it trains for, counted from the start of a run it continues, so more than the steps that run reached. More steps learn more of the text, and past the lowest validation loss the model starts to memorise it rather than learn from it.', type: 'integer', default: '5000', min: 100, max: 30000, example: null },
				{ flag: '--learning-rate', title: 'Learning rate', description: 'The largest step it takes. It climbs to this over the warm-up steps, then eases down along a cosine curve to a tenth of it by the last step. Too high and the loss jumps about or stops falling; too low and it learns little in the steps it has.', type: 'number', default: '0.001', min: 0.0001, max: 0.01, example: null },
				{ flag: '--warm-up-steps', title: 'Warm-up steps', description: 'How many steps the learning rate takes to climb from almost nothing to its largest, so the first steps from random weights do not throw the model off course. Keep it well short of the training steps: a warm-up as long as the run only ever climbs and never eases down.', type: 'integer', default: '100', min: 0, max: 2000, example: null },
				{ flag: '--dropout', title: 'Dropout', description: "The share of the model's activations switched off at random at each training step, so it cannot lean on any one of them and learns patterns rather than the text by heart. Higher holds off overfitting longer but learns more slowly; 0 switches it off.", type: 'number', default: '0.2', min: 0, max: 0.5, example: null },
				{ flag: '--weight-decay', title: 'Weight decay', description: "How hard each step pulls the model's weights back toward zero, so it keeps to simple patterns that hold beyond the text it trains on. Higher holds off overfitting more; too high and it cannot learn the text at all; 0 switches it off.", type: 'number', default: '0.1', min: 0, max: 0.5, example: null },
				{ flag: '--patience', title: 'Patience', description: 'How many evaluations, one every 100 steps, may pass without a lower validation loss before the run ends itself and frees the card; its checkpoint keeps the weights of the lowest. 0 trains to the last step whatever the validation loss does. On a run it continues, a run that ended itself goes on only with a higher Patience, or 0: at the same, it ends again before another step.', type: 'integer', default: '5', min: 0, max: 50, example: null },
				{ flag: '--input-data-path', title: 'Training text', description: 'A plain UTF-8 text file it learns to write like: the first 90% is trained on and the last 10% kept for validation.', type: 'input', default: '/input/shakespeare.txt', min: null, max: null, example: { title: 'Shakespeare (1.1 MB)', url: 'https://windlet.io/examples/shakespeare-v1.txt', bytes: 1115394, sha256: '86c4e6aa9db7c042ec79f339dcb96d42b0075e16b8fc2e86bf0ca57e2dc565ed' } }
			]
		},
		{
			name: 'planted-bugs',
			title: 'Fine-tune a model to find a planted bug',
			description:
				"Fine-tunes Qwen2.5-Coder-1.5B-Instruct, a small open code model, to find a bug planted in a function. Each function comes from an open-source C# or TypeScript repository, once as written and once with one operator on one line changed: == to !=, < to <=, && to ||, true to false, a dropped !. The model answers with the number of the changed line, or none. It trains a LoRA adapter on 5,035 such pairs from 35 repositories and is tested on 300 pairs from three it never sees: before its first step and every tenth of the run, or every 10 steps in a run shorter than 100, the order's Training tab charts how often it names the planted line and how often it names a line in a function that has no bug. Untrained, it names a line in every clean function and finds the planted one about one time in seven; on an RTX 5090, 50 steps take about 3 minutes and find about a third, 250 steps about 12 minutes and find three in four. /output keeps the adapter of its lowest validation loss, which Talk to a fine-tuned model loads on the Models tab, its last state, its scores and its answers before and after for six pairs, each function as written and with its bug planted. With Patience it ends itself once its validation loss has stopped falling, saying so in its log before its answers. It can continue an earlier planted-bugs run from that order's output, and Training steps is the total, not the steps added: to add 250 steps to a run of 250, set Training steps to 500. Given the same functions file and the same Training steps, a run stopped part way carries on as one run would; a run that reached its last step and is continued to more climbs back up the learning rate's curve, so it ends elsewhere. Given another functions file, it first scores the run's adapter on that file's val functions and trains it further on its pairs, which is how to fine-tune the best adapter on new data. Patience is what this order sets, and the adapter keeps the run's rank. The model is in the image, about 8 GB, which a machine's first run downloads. Needs 12 GB of GPU memory and a driver that supports CUDA 13.",
			image: 'registry.windlet.io/playground/planted-bugs@sha256:6663b3d725fec537ad266356a95fbbf2b0e4b6d959d277b6fe10cefb782909f7',
			args: ['--input-data-path', '/input/planted-bugs.jsonl', '--output-dir', '/output', '--steps', '50', '--lr', '0.0002', '--rank', '16', '--eval-interval', '0', '--patience', '3'],
			deadline_seconds: 7200,
			disk_bytes: 4294967296,
			memory_bytes: null,
			contract: '1.0',
			resume: ['--resume', '{dir}'],
			resume_file: 'adapter-last.pt',
			measures: [
				{ name: 'val_found', title: 'Planted bugs found', description: 'The share of the held-back functions with a planted bug whose line it names, from 0 to 1.', better: 'higher' },
				{ name: 'val_false_alarm', title: 'False alarms', description: 'The share of the held-back clean functions in which it names a line all the same, from 0 to 1.', better: 'lower' },
				{ name: 'val_pair_ranked', title: 'Pairs ranked right', description: 'The share of pairs, a function and its twin with a planted bug, where it finds the planted one the likelier to hold a bug, from 0 to 1; 0.5 is chance.', better: 'higher' },
				{ name: 'val_auc', title: 'Bug or clean, told apart', description: 'How well its score tells every held-back function with a bug from every clean one, from 0 to 1; 0.5 is chance.', better: 'higher' },
				{ name: 'loss', title: 'Error on the examples it trains on', description: 'How far its words are from the wanted ones on the examples it trains on, averaged since the line before: it should fall, fast at first. Near 0 while the held-back error stays higher means it is learning its examples by heart.', better: 'lower' },
				{ name: 'val_loss', title: 'Error on the held-back examples', description: 'The same error on examples it never trains on, which says whether it learned the task: the adapter kept in /output as adapter.pt is the one of its lowest step, which the chart marks as best.', better: 'lower' },
				{ name: 'lr', title: 'Learning rate', description: 'A setting, not a result: how far each step may move the adapter. It climbs over the first steps and eases down to the last.', better: null }
			],
			arguments: [
				{ flag: '--steps', title: 'Training steps', description: "How many steps it trains for, each on about 85 functions, counted from the start of a run it continues, so more than the steps that run reached. 50 show it learning in a few minutes; past 250 it gains little more on the example's functions.", type: 'integer', default: '50', min: 10, max: 1000, example: null },
				{ flag: '--lr', title: 'Learning rate', description: 'How far each step moves the adapter. Too high and the scores jump about or collapse; too low and 50 steps learn little.', type: 'number', default: '0.0002', min: 1e-05, max: 0.001, example: null },
				{ flag: '--rank', title: 'Adapter rank', description: 'How many numbers the adapter learns for each layer it corrects: 16 is plenty for one task; higher learns more, but slower and with more memory. A run it continues keeps its own, whatever this says.', type: 'integer', default: '16', min: 4, max: 64, example: null },
				{ flag: '--eval-interval', title: 'Evaluation interval', description: 'How many steps pass between scorings on every val function: 0 is a tenth of the run and at least 10. Each scoring takes time from training, and Patience counts them.', type: 'integer', default: '0', min: 0, max: 500, example: null },
				{ flag: '--patience', title: 'Patience', description: "How many evaluations may pass without a lower validation loss before the run ends itself and frees the card; /output keeps the adapter of the lowest. 0 trains to the last step whatever the validation loss does. On a run it continues on the same functions it counts the run's evaluations too: a run that ended itself ends again at once at the same Patience, and at any other, or 0, trains on at least to its next evaluation; it ends there again unless its validation loss has fallen or Patience is more than the evaluations it has gone without a lower one.", type: 'integer', default: '3', min: 0, max: 50, example: null },
				{ flag: '--input-data-path', title: 'Functions', description: "A JSON Lines file with one function per line, each with split (train or val), pair, repo, path, licence, code with numbered lines, bug_line (the planted line's number, or null when clean) and mutation (its name, or null). Every pair holds one clean function and the same function with its bug planted, and val needs at least one pair.", type: 'input', default: '/input/planted-bugs.jsonl', min: null, max: null, example: { title: 'Planted bugs in 38 open-source repositories (11.6 MB)', url: 'https://windlet.io/examples/planted-bugs-v1.jsonl', bytes: 11619038, sha256: '3c2c52380f26b9b0af2d5e3998f6603a8324dc580a0c2c6b038274feb49dd3d4' } }
			]
		},
		{
			name: 'fine-tune',
			title: 'Fine-tune a small model on your own examples',
			description:
				'Teaches a small open chat model your own task from examples of it: a format to answer in, a classification, an extraction, a house style. Give it a JSON Lines file of conversations that end with the answer you want, or of prompt and completion pairs, and it trains a LoRA adapter, a small correction beside the model\'s frozen weights, on the assistant\'s words alone. It scores the adapter before its first step and every tenth of the run on examples it keeps back: the order\'s Training tab charts the training and validation loss, and the share of the first held-back examples, Examples answered of them, that it now answers exactly, which is the score to watch when an answer is right or wrong. Keep back examples unlike the ones it trains on, from other people, projects or phrasings, marked "split": "val", so the score shows whether it learned the task rather than its examples; examples with no split are shared out by Validation share. With Patience it ends itself once its validation loss has stopped falling. /output keeps the adapter of its lowest validation loss, adapter.json naming the base model and revision it fits, by which Talk to a fine-tuned model loads it on the Models tab, its scores, and up to six of the examples it answers, as answered before its first step and at its last evaluation, which is past the kept adapter\'s whenever its lowest validation loss came earlier. The example file arranges meetings: 2,000 messages to train on and 200 to score on, each answered with one line of JSON. The three base models, all Apache-2.0, are in the image, about 9 GB, which a machine\'s first run downloads. A run starts from the base model; it does not continue an earlier one yet. Needs a GPU with bfloat16 (from the RTX 30 series and A100 on) and a driver that supports CUDA 13; the memory it takes grows with Batch tokens and with how much of each example is the answer, so lower Batch tokens if a run stops out of memory. As it comes, on the example file, it held up to 22 GB of an RTX 6000 Ada\'s 48 GB and its 200 steps ran in under 10 minutes, about 3 seconds a step with its scorings; on a card of 24 GB or less, start with Batch tokens lower.',
			image: 'registry.windlet.io/playground/fine-tune@sha256:3cdbcb3d8e1cfdf2b4f3b7c5e697eb1900e7525fd3737f44604b633b4daf65c7',
			args: ['--input-data-path', '/input/examples.jsonl', '--output-dir', '/output', '--model', 'qwen2.5-1.5b-instruct', '--steps', '200', '--lr', '0.0002', '--rank', '16', '--eval-interval', '0', '--patience', '3', '--max-tokens', '16384', '--val-share', '0.1', '--eval-answers', '20', '--max-length', '2048'],
			deadline_seconds: 14400,
			disk_bytes: 4294967296,
			memory_bytes: null,
			contract: '1.0',
			measures: [
				{ name: 'val_exact', title: 'Answers exactly right', description: 'The share of the held-back examples it answers exactly as wanted, from 0 to 1, over the first Examples answered of them. Its first point, at step 0, is the model before any training. The score to watch when an answer is right or wrong.', better: 'higher' },
				{ name: 'loss', title: 'Error on the examples it trains on', description: 'How far its words are from the wanted ones on the examples it trains on, averaged since the line before: it should fall, fast at first. Near 0 while the held-back error stays higher means it is learning its examples by heart.', better: 'lower' },
				{ name: 'val_loss', title: 'Error on the held-back examples', description: 'The same error on examples it never trains on, which says whether it learned the task: the adapter kept in /output is the one of its lowest step, which the chart marks as best. Its first point, at step 0, is the model before any training.', better: 'lower' },
				{ name: 'lr', title: 'Learning rate', description: 'A setting, not a result: how far each step may move the adapter. It climbs over the first steps and eases down to the last.', better: null }
			],
			arguments: [
				{ flag: '--model', title: 'Base model', description: 'The open model it fine-tunes. qwen2.5-0.5b-instruct is the fastest, for a first try or a simple task; qwen2.5-1.5b-instruct is a general chat model and the one to start with; qwen2.5-coder-1.5b-instruct was trained on code, for answers in code or JSON. The adapter fits only the model it was trained on.', type: 'choice', default: 'qwen2.5-1.5b-instruct', min: null, max: null, choices: ['qwen2.5-0.5b-instruct', 'qwen2.5-1.5b-instruct', 'qwen2.5-coder-1.5b-instruct'], example: null },
				{ flag: '--steps', title: 'Training steps', description: 'How many steps it trains for, each on a batch of about Batch tokens of examples. More steps learn more of the task, and past the lowest validation loss the model starts to learn its examples by heart: Patience ends it there.', type: 'integer', default: '200', min: 10, max: 2000, example: null },
				{ flag: '--lr', title: 'Learning rate', description: 'How far each step moves the adapter at most: it climbs to this over the first steps and eases down to a tenth of it by the last. Too high and the scores jump about or collapse; too low and it learns little in the steps it has.', type: 'number', default: '0.0002', min: 1e-05, max: 0.001, example: null },
				{ flag: '--rank', title: 'Adapter rank', description: 'How many numbers the adapter learns for each layer it corrects: 16 is plenty for one task; higher learns more, but slower and with more memory.', type: 'integer', default: '16', min: 4, max: 64, example: null },
				{ flag: '--eval-interval', title: 'Evaluation interval', description: 'How many steps pass between scorings on the held-back examples: 0 is a tenth of the run and at least 10. Each scoring takes time from training, and Patience counts them.', type: 'integer', default: '0', min: 0, max: 500, example: null },
				{ flag: '--patience', title: 'Patience', description: 'How many evaluations may pass without a lower validation loss before the run ends itself and frees the card; /output keeps the adapter of the lowest. 0 trains to the last step whatever the validation loss does.', type: 'integer', default: '3', min: 0, max: 50, example: null },
				{ flag: '--max-tokens', title: 'Batch tokens', description: "How many tokens of examples one step trains on, padding counted. More is a steadier step and more of the card's memory: lower it if a run stops out of memory, most of all when the answers are long.", type: 'integer', default: '16384', min: 2048, max: 65536, example: null },
				{ flag: '--val-share', title: 'Validation share', description: 'The share of the examples with no split that it keeps back to score on, picked the same way on every run. Examples marked "split": "train" or "val" stay where they are marked. At 0 it keeps none back, so the file must mark some "split": "val", or the run ends at its start saying so.', type: 'number', default: '0.1', min: 0, max: 0.5, example: null },
				{ flag: '--eval-answers', title: 'Examples answered', description: 'How many of the held-back examples, the first in the file, it answers at each evaluation to score the share it gets exactly right; /output shows up to six of them. More is a steadier score and a slower evaluation; 0 scores the loss alone and shows none.', type: 'integer', default: '20', min: 0, max: 200, example: null },
				{ flag: '--max-length', title: 'Longest example', description: "The longest example it keeps, in tokens, about four characters each: a longer one is left out, and its log names its line. Longer examples take more of the card's memory.", type: 'integer', default: '2048', min: 256, max: 8192, example: null },
				{ flag: '--input-data-path', title: 'Examples', description: 'A JSON Lines file, one example per line: either {"messages": [{"role": "system", "content": ...}, {"role": "user", "content": ...}, {"role": "assistant", "content": ...}]}, an optional system message first, then the user and the assistant in turn, ending with the answer it learns to write, or {"prompt": ..., "completion": ...}. Each may say "split": "train" or "val". A line that is neither is refused with its number. Every assistant message is learned, never what the user or the system wrote.', type: 'input', default: '/input/examples.jsonl', min: null, max: null, example: { title: 'Arranging meetings, answered in JSON (1.1 MB)', url: 'https://windlet.io/examples/meetings-v1.jsonl', bytes: 1113180, sha256: '5381df95f3ef1711ac90cc06c55a6defda01ca26c44c4b1da409c68fe1a9078a' } }
			]
		}
	];
}

export function mockOverview(now = Date.now()): AccountOverview {
	return { orders: mockOrders(now).orders, menu: mockMenu(), menuUnavailable: false, templates: mockTemplates(), nodes: mockNodes(now).nodes };
}

export const NO_PENDING_REGISTRATION = 'No pending registration for that code. It may have expired - ask the agent to start again - or the code is not the one it showed you.';

const REGISTRATION_TTL = 15 * MINUTE;

export const SIMULATED_NODE = 'windlet-sim';
export const SIMULATED_NODE_REFUSED = `Name: '${SIMULATED_NODE}' is the platform's own capacity; give the node another name.`;
export const NO_SUCH_NODE = 'Node: no node of this account with this name. get-nodes lists them.';

let decided: { action: 'approve' | 'deny'; at: number } | null = null;
let agent: { label: string; at: number } | null | undefined;
let upgrades: { value: string; by: string; at: number } | null = null;

export function forgetMockState(): void {
	decided = null;
	agent = undefined;
	upgrades = null;
	addedNodes.clear();
	nodeKeys.clear();
	liveBase = null;
	placed.clear();
	stoppedOwn.clear();
	stored.clear();
	uploads.clear();
	forgotten.clear();
	served.clear();
	setResults.clear();
	resetModelTags();
	modelNames.clear();
}

const MOCK_QUOTA = 50 * 1024 ** 3;
const UPLOAD_TTL = 15 * MINUTE;
const stored = new Map<string, { bytes: number; at: number }>();
const uploads = new Map<string, { key: string; bytes: number; received: number | null; expires: number }>();

const forgotten = new Set<string>();

export function mockStorage(now = Date.now()): Storage {
	const objects = [...stored].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, o]) => ({ key, bytes: o.bytes, stored_at: iso(o.at) }));
	const outputs = ownRuns(now)
		.filter((r) => outputStateOf(r) === 'stored')
		.sort((a, b) => (b.to ?? 0) - (a.to ?? 0))
		.map((r) => ({ order: r.order, bytes: mockJobOutput(r.order, now)?.bytes ?? 0 }));
	const open = [...uploads.values()].reduce((n, u) => n + u.bytes, 0);
	const used = objects.reduce((n, o) => n + o.bytes, 0) + outputs.reduce((n, o) => n + o.bytes, 0);
	return { objects, used_bytes: used, open_uploads_bytes: open, quota_bytes: MOCK_QUOTA, over_quota: used >= MOCK_QUOTA, next: null, outputs };
}

export function mockObjectUrl(key: string, now = Date.now()): ObjectUrl | null {
	const held = stored.get(key);
	return held ? { key, bytes: held.bytes, url: `data:application/octet-stream;base64,${btoa('mock object ' + key)}`, expires_at: iso(now + 15 * MINUTE) } : null;
}

export function mockDeleteObject(key: string, correlationId: string): CommandAccepted | string {
	if (!stored.delete(key)) return 'Key: the account holds no such object. get-storage lists them.';
	return { id: correlationId, correlationId };
}

export function mockForgetOutput(order: string, correlationId: string, now = Date.now()): CommandAccepted | string {
	const run = ownRun(order, now);
	if (!run || outputStateOf(run) !== 'stored') return "Order: its output is not stored. get-job-output says.";
	forgotten.add(order);
	return { id: correlationId, correlationId };
}

export function mockPlayground(now = Date.now()): Playground {
	return { templates: mockTemplates(), storage: mockStorage(now), menu: { ...mockMenu(), charged: false, own_models: [mockOwnModel()] }, menuUnavailable: false, runs: mockEarlierRuns(now), runsShort: null };
}

function mockEarlierRuns(now: number): EarlierRun[] {
	const names = resumeNamesOf(mockTemplates()).names;
	const trained = [
		...placedRuns(now)
			.filter((r) => r.outcome === 'finished' && r.to !== null)
			.sort((a, b) => b.to! - a.to!)
			.map((r) => ({ order: r.order, ended_at: iso(r.to!), files: PLACED_FILES })),
		{ order: MOCK_TRAINED_ORDER, ended_at: iso(windowFrom(now) + 2 * DAY + 22.5 * HOUR), files: MOCK_FILES['o-0901'] ?? [] }
	];
	return trained.flatMap((t) => {
		const held = names.filter((n) => t.files.some((f) => baseName(f.path) === n));
		return held.length > 0 ? [{ order: t.order, ended_at: t.ended_at, outcome: 'finished' as const, files: held }] : [];
	});
}

function mockOwnModel(): OwnModel {
	const gpu = mockRtx5090();
	return { model: gpu.name, memory_bytes: gpu.memory.total_bytes, compute: { api: 'cuda' }, disk_bytes: 50 * 1024 ** 3, devices: 1, devices_free: placedRuns(Date.now()).some((r) => r.to === null) ? 0 : 1 };
}

export function mockUploadPath(accountId: string, upload: string): string {
	return `/accounts/${encodeURIComponent(accountId)}/playground/upload/${upload}`;
}

export function mockRequestUpload(accountId: string, key: string, bytes: number, correlationId: string, now = Date.now()): CommandAccepted & { answer: UploadPlan } {
	const upload = crypto.randomUUID().replaceAll('-', '');
	uploads.set(upload, { key, bytes, received: null, expires: now + UPLOAD_TTL });
	return { id: correlationId, correlationId, answer: { upload, key, bytes, expires_at: iso(now + UPLOAD_TTL), single: { url: mockUploadPath(accountId, upload) } } };
}

export function mockReceiveUpload(upload: string, bytes: number, now = Date.now()): boolean {
	const open = uploads.get(upload);
	if (!open || open.expires < now) return false;
	open.received = bytes;
	return true;
}

export function mockCompleteUpload(upload: string, correlationId: string, now = Date.now()): CommandAccepted | string {
	const open = uploads.get(upload);
	if (!open) return 'No open upload has that id.';
	if (open.received === null) return 'Its bytes were not uploaded yet: PUT them to its url first.';
	uploads.delete(upload);
	if (open.received !== open.bytes) return `Bytes: ${open.received} B arrived, not the ${open.bytes} B asked for, so the object was deleted.`;
	stored.set(open.key, { bytes: open.bytes, at: now });
	return { id: correlationId, correlationId };
}

export function mockPlaceOrder(correlationId: string, inputs: string[], now = Date.now()): CommandAccepted | string {
	const missing = inputs.find((key) => (isOrderOutput(key) ? !mockEarlierRuns(now).some((r) => outputKeyOf(r.order) === key) : !stored.has(key)));
	if (missing) return `Inputs: ${missing} is not in your storage.`;
	placed.set(correlationId, now);
	return { id: correlationId, correlationId };
}

export function mockRegistration(code: string, now = Date.now()): Registration | null {
	if (decided || code !== MOCK_USER_CODE) return null;
	return {
		registrationId: MOCK_REGISTRATION_ID,
		agentLabel: MOCK_AGENT_LABEL,
		connection: MOCK_CONNECTION,
		userCode: formatUserCode(MOCK_USER_CODE),
		expiresAt: iso(now + REGISTRATION_TTL - MINUTE),
		credentialLifetime: 'durable',
		keyModel: "several-keys: approving adds a key, and the account's other keys keep working."
	};
}

export function mockDecide(action: 'approve' | 'deny', registrationId: string, code: string, now = Date.now()): CommandAccepted | null {
	if (decided || registrationId.toLowerCase() !== MOCK_REGISTRATION_ID || code !== MOCK_USER_CODE) return null;
	decided = { action, at: now };
	if (action === 'approve') agent = { label: MOCK_CONNECTION, at: now };
	return { id: crypto.randomUUID(), correlationId: registrationId };
}

function mockAgentKey(now: number): AccountKey[] {
	if (agent === null) return [];
	if (agent) return [{ id: 'default', label: agent.label, kind: 'agent', created_at: iso(agent.at), last_used_at: null }];
	return [{ id: 'default', label: 'order-agent', kind: 'agent', created_at: iso(windowFrom(now) - 6 * DAY), last_used_at: iso(now - 26 * HOUR) }];
}

function mockNodeKeys(now: number): AccountKey[] {
	const keys: AccountKey[] = [];
	const fixture = nodeKeys.get(MOCK_NODE);
	if (fixture === undefined) keys.push({ label: MOCK_NODE, kind: 'node', node: MOCK_NODE, created_at: iso(windowFrom(now) - 3 * DAY), last_used_at: iso(now - HOUR) });
	else if (fixture !== null) keys.push({ label: MOCK_NODE, kind: 'node', node: MOCK_NODE, created_at: iso(fixture), last_used_at: null });
	for (const name of addedNodes.keys()) {
		const at = nodeKeys.get(name);
		if (typeof at === 'number') keys.push({ label: name, kind: 'node', node: name, created_at: iso(at), last_used_at: null });
	}
	return keys;
}

const UPGRADE_VALUES = ['manual', 'automatic'];

function mockSettings(): AccountSetting[] {
	return [
		{
			name: 'node.upgrades',
			label: 'Node upgrades',
			description:
				'How the nodes this account hosts move to a newer build. manual: a node stays on its build until its owner runs the install command again. automatic: a node upgrades itself while it runs no order, draining first so nothing new is placed on it.',
			values: UPGRADE_VALUES,
			value: upgrades?.value ?? 'manual',
			default: 'manual',
			is_default: upgrades === null,
			set_by: upgrades?.by ?? null,
			set_at: upgrades ? iso(upgrades.at) : null
		}
	];
}

export function mockSetSetting(accountId: string, name: string, value: string, now = Date.now()): CommandAccepted | string {
	if (name !== 'node.upgrades') return `Name: '${name}' is no setting of the account; get-settings lists them.`;
	if (!UPGRADE_VALUES.includes(value)) return `Value: node.upgrades takes ${UPGRADE_VALUES.join(' or ')}.`;
	if ((upgrades?.value ?? 'manual') !== value) upgrades = { value, by: accountId, at: now };
	return accepted();
}

let mockModelKey: { hint: string; at: number } | null = null;

export function mockSetModelKey(key: string, now = Date.now()): CommandAccepted {
	mockModelKey = { hint: key.slice(-4), at: now };
	return accepted();
}

export function mockClearModelKey(): CommandAccepted {
	mockModelKey = null;
	return accepted();
}

export function mockAccount(accountId: string, now = Date.now()): AccountView {
	return {
		account_id: accountId,
		created_at: iso(windowFrom(now) - 20 * DAY),
		email: null,
		keys: [...mockAgentKey(now), ...mockNodeKeys(now)],
		settings: mockSettings(),
		model_keys: [{ provider: 'openai', configured: mockModelKey !== null, key_hint: mockModelKey?.hint ?? null, set_at: mockModelKey ? iso(mockModelKey.at) : null }]
	};
}

function fakeKey(kind: 'agent' | 'node'): string {
	return `mock-${kind}-key-${crypto.randomUUID().replaceAll('-', '')}`;
}

function issued(accountId: string, origin: string, kind: 'agent' | 'node'): IssuedKey {
	const endpoint = `${origin}/api/best/tenants/${encodeURIComponent(accountId)}`;
	return {
		access_token: fakeKey(kind),
		token_type: 'apikey',
		tenant_id: accountId,
		note: `A fake ${kind} key from the mock: it opens nothing.`,
		auth_header: 'X-Api-Key',
		endpoint,
		manifest: `${origin}/.well-known/best/${encodeURIComponent(accountId)}`,
		events: `${endpoint}/events/stream`,
		http: { header: 'X-Api-Key: <access_token>', commands: `${endpoint}/commands`, queries: `${endpoint}/queries`, events: `${endpoint}/events` }
	};
}

function accepted(): CommandAccepted {
	const id = crypto.randomUUID();
	return { id, correlationId: id };
}

export function mockMintKey(accountId: string, label: string, origin: string, now = Date.now()): CommandAnswered<AgentKeyIssued> {
	agent = { label: label || 'account page', at: now };
	return { ...accepted(), answer: { ...issued(accountId, origin, 'agent'), key_id: 'default', label: agent.label } };
}

export function mockRevokeKey(): CommandAccepted {
	agent = null;
	return accepted();
}

export function mockRegisterNode(accountId: string, name: string, correlationId: string, origin: string, now = Date.now()): CommandAnswered<NodeKeyIssued> | string {
	if (name === SIMULATED_NODE) return SIMULATED_NODE_REFUSED;
	if (name !== MOCK_NODE && !addedNodes.has(name)) addedNodes.set(name, now);
	nodeKeys.set(name, now);
	return { id: crypto.randomUUID(), correlationId, answer: { ...issued(accountId, origin, 'node'), node: name } };
}

export function mockRevokeNodeKey(name: string): CommandAccepted | string {
	if (name !== MOCK_NODE && !addedNodes.has(name)) return NO_SUCH_NODE;
	nodeKeys.set(name, null);
	return accepted();
}

export const MOCK_TRAINED_ORDER = '6c1f4e2a-8b3d-4c5e-9f70-1a2b3c4d5e6f';
const MOCK_SERVER_READY_MS = 4000;
const MOCK_REPLY = `Than thou art, my lord, and so I leave thee:
For what the heavens have given, let none take;
And therefore, gentle cousin, speak no more,
But let the night be merry and the morning kind.

ROMEO:
What say'st thou, nurse? Is it the morn already?
`;
const served = new Map<string, { from: number; to: number | null }>();

export function mockModelServers(): ModelServer[] {
	return [
		{
			name: 'couch-gpt',
			title: 'Talk to a small GPT',
			description: 'Loads a checkpoint the couch template trained and continues what you write, a character at a time, in the style of the text it learned. It is a base model, not a chat model: it reads only your last message, drops any character its training text never held, and answers with the continuation alone. Temperature 0 always picks the likeliest character; higher is more varied. A reply of 500 characters takes about a second on an RTX 5090. Needs a driver that supports CUDA 13.',
			image: 'registry.windlet.io/playground/gpt-serve@sha256:ec845b82961affceefc2a52ef57397d28c003a54fad9c5c422407ee34cc12893',
			loads: 'checkpoint.pt',
			args: ['--checkpoint', '{file}'],
			port: 8080,
			deadline_seconds: 1800,
			disk_bytes: 2147483648,
			contract: '1.0'
		},
		{
			name: 'adapter-chat',
			title: 'Talk to a fine-tuned model',
			description: "Loads the LoRA adapter a fine-tune or planted-bugs run trained, by the adapter.json the run left beside adapter.pt, on the small open model it was trained on, and answers your messages as that model does with what it learned. It reads files beside adapter.json, so Inputs is the run's whole output, orders/<order id>/, and only a run's own output loads, never an adapter.json uploaded alone. It starts the conversation with the system message the run's examples shared, which runs from Windlet.Training 0.6.0 on record (an earlier fine-tune run answers with none), and leaves out its oldest turns past 8192 tokens. Temperature 0 gives the greedy answer, the one the run scored itself by; higher is more varied. It shares its image's layers with fine-tune, so on a machine that ran one it starts in seconds; on an A100 40GB it loaded either trainer's adapter about 6 s after starting and answered in a second or two. Needs a driver that supports CUDA 13.",
			image: 'registry.windlet.io/playground/adapter-serve@sha256:db53e52b2e037101e3e8c2afe3e4f43336512916e76301f749e1cc33e6161824',
			loads: 'adapter.json',
			args: ['--adapter', '{file}'],
			port: 8080,
			deadline_seconds: 1800,
			disk_bytes: 2147483648,
			contract: '1.0'
		}
	];
}

function servedOrderOf(order: string, run: { from: number; to: number | null }, now: number): Order {
	const ready = now - run.from >= MOCK_SERVER_READY_MS;
	return {
		job: ready ? order : null,
		order,
		cloud: MOCK_CLOUD,
		size: null,
		phase: run.to !== null ? 'ended' : ready ? 'running' : 'pulling',
		attempt: 1,
		queued_at: iso(run.from),
		started_at: ready ? iso(run.from + MOCK_SERVER_READY_MS) : null,
		ended_at: run.to === null ? null : iso(run.to),
		outcome: run.to === null ? null : 'stopped',
		reason: run.to === null ? null : REASON.stopped,
		deadline_seconds: 1800,
		receipt: null,
		port: 8080,
		endpoint: ready && run.to === null ? `https://${order}.run.test` : null
	};
}

export function mockModels(now = Date.now()): Models {
	const servers = mockModelServers();
	const trained = [
		...placedRuns(now)
			.filter((r) => r.outcome === 'finished' && r.to !== null)
			.map((r) => ({ order: r.order, ended_at: iso(r.to!), files: PLACED_FILES })),
		{ order: MOCK_TRAINED_ORDER, ended_at: iso(windowFrom(now) + 2 * DAY + 22.5 * HOUR), files: MOCK_FILES['o-0901'] ?? [] }
	];
	const models = [...trained.flatMap((t) => modelsOfOrder(servers, t, t.files)), ...modelsOfStorage(servers, mockStorage().objects)];
	const loaded = [...served].reverse().find(([, run]) => run.to === null);
	return {
		servers,
		models,
		scorers: [],
		scores: [],
		scoresUnavailable: false,
		evalDefault: null,
		incomplete: false,
		loaded: loaded ? servedOrderOf(loaded[0], loaded[1], now) : null,
		endedLoads: [...served].filter(([, run]) => run.to !== null).map(([order]) => order),
		menu: { ...mockMenu(), charged: false, own_models: [mockOwnModel()] },
		menuUnavailable: false
	};
}

export function mockLoadModel(correlationId: string, now = Date.now()): CommandAccepted | string {
	if ([...served.values()].some((run) => run.to === null)) return 'A model is loaded already: unload it first.';
	served.set(correlationId, { from: now, to: null });
	return { id: correlationId, correlationId };
}

export function mockStopJob(order: string, now = Date.now()): CommandAccepted | string {
	const run = served.get(order);
	if (run && run.to === null) {
		run.to = now;
		return { id: order, correlationId: order };
	}
	if (!ownRuns(now).some((r) => r.order === order && r.to === null)) return 'The order is not one of yours that has not ended.';
	stoppedOwn.set(order, now);
	return { id: order, correlationId: order };
}

export function mockServedOrder(order: string, now = Date.now()): Order | null {
	const run = served.get(order);
	return run ? servedOrderOf(order, run, now) : null;
}

export function mockChatReply(messages: ChatMessage[], maxTokens: number): string {
	const last = messages.at(-1)?.content ?? '';
	return `${last.length % 2 === 0 ? '' : ' '}${MOCK_REPLY}`.slice(0, maxTokens);
}

const MOCK_UPLOADED_MODEL = 'models/synion/20261203-full154-epoch-3/';
const MOCK_UPLOADED_RESULTS = '# 70% solved\n\n140 of 200 samples on the Synion bench (95% interval 62% to 78%).\n\n| Section | Solved |\n| --- | ---: |\n| Planted bugs | 81% |\n| Refactors | 58% |\n';
const MOCK_MODEL_MARKERS = new Set(['adapter_config.json', 'config.json', 'checkpoint.pt', 'adapter.json']);
const modelTags = new Map<string, string[]>([[MOCK_UPLOADED_MODEL, ['synion']]]);

function resetModelTags(): void {
	modelTags.clear();
	modelTags.set(MOCK_UPLOADED_MODEL, ['synion']);
}
const modelNames = new Map<string, string | null>();

function folderOfPath(path: string): string {
	return path.slice(0, path.lastIndexOf('/') + 1);
}

function mockModelRows(now: number): AccountModel[] {
	const trained = ownRuns(now)
		.filter((r) => outputStateOf(r) === 'stored')
		.flatMap((r) => {
			const files = mockJobOutput(r.order, now)?.files ?? [];
			const folders = [...new Set(files.filter((f) => MOCK_MODEL_MARKERS.has(baseName(f.path))).map((f) => folderOfPath(f.path)))];
			return folders.map((folder): AccountModel => {
				const model = `orders/${r.order}/${folder}`;
				const own = modelNames.get(model);
				return {
					model,
					kind: 'order',
					order: r.order,
					name: own ?? `Order ${r.order.slice(0, 6)}${folder ? ` · ${folder.replace(/\/$/, '')}` : ''}`,
					named: own ? 'own' : 'made',
					tags: modelTags.get(model) ?? [],
					stored_at: iso(r.to ?? now),
					expires_at: null,
					expiry: 'platform',
					has_results: files.some((f) => f.path === `${folder}results.md` || f.path === 'results.md') || mockOrderResults(r.order, now)?.source === 'set',
					files_truncated: false
				};
			});
		});
	const own = modelNames.get(MOCK_UPLOADED_MODEL);
	const uploaded: AccountModel = {
		model: MOCK_UPLOADED_MODEL,
		kind: 'upload',
		order: null,
		name: own ?? '20261203-full154-epoch-3',
		named: own ? 'own' : 'made',
		tags: modelTags.get(MOCK_UPLOADED_MODEL) ?? [],
		stored_at: iso(windowFrom(now) + DAY),
		expires_at: null,
		expiry: 'platform',
		has_results: true,
		files_truncated: false
	};
	return [...trained, uploaded].sort((a, b) => (a.stored_at === b.stored_at ? (a.model < b.model ? -1 : 1) : a.stored_at < b.stored_at ? 1 : -1));
}

export function mockAccountModels(tag: string | null, after: string | null, now = Date.now()): AccountModels {
	const all = mockModelRows(now);
	const rows = all.filter((m) => showsUnder(m, tag));
	const from = after === null ? 0 : rows.findIndex((m) => `${m.stored_at}|${m.model}` === after) + 1;
	return { models: rows.slice(from), next: null, tags: [...new Set(all.flatMap((m) => m.tags))].sort(), cut: false };
}

export function mockAccountModelResults(model: string, now = Date.now()): ModelResults | null {
	const row = mockModelRows(now).find((m) => m.model === model);
	if (!row) return null;
	if (row.kind === 'upload') return { model, source: 'upload', markdown: MOCK_UPLOADED_RESULTS, set_at: null, unread: null };
	const root = model === `orders/${row.order}/`;
	const results = mockOrderResults(row.order!, now);
	const source = !root && results?.source === 'run' ? 'order' : (results?.source ?? null);
	const unread = !root && results?.unread ? `its order's ${results.unread.replace(/^its /, '')}` : (results?.unread ?? null);
	return { model, source, markdown: results?.markdown ?? null, set_at: results?.set_at ?? null, unread };
}

export function mockTagModel(model: string, tag: string, held: boolean, correlationId: string, now = Date.now()): CommandAccepted | string {
	const row = mockModelRows(now).find((m) => m.model === model);
	if (!row) return 'Model: the account holds no such model. get-models lists them.';
	const tags = row.tags.filter((t) => t !== tag);
	if (held && tag !== 'hidden' && !row.tags.includes(tag) && row.tags.filter((t) => t !== 'hidden').length >= 16) return 'Tag: a model holds at most 16 tags; untag-model takes one off first.';
	modelTags.set(model, held ? [...tags, tag].sort() : tags);
	return { id: correlationId, correlationId };
}

export function mockNameModel(model: string, name: string, correlationId: string, now = Date.now()): CommandAccepted | string {
	if (!mockModelRows(now).some((m) => m.model === model)) return 'Model: the account holds no such model. get-models lists them.';
	modelNames.set(model, name || null);
	return { id: correlationId, correlationId };
}
