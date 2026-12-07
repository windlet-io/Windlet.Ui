import type { ModelScore, ModelScorer, ModelServer, Order, OrderTemplate, OutputFile, StoredModel, StoredObject, StoredOutput, TemplateMeasure } from './apiTypes';
import { INPUT_ROOT } from './playground';

export const MODELS_LISTED = 50;
export const CHAT_MESSAGES_MAX = 50;
export const CHAT_CONTENT_MAX = 8000;
export const CHAT_TOKENS_MAX = 2000;
export const CHAT_TOP_K_MAX = 1000;
export const CHAT_TEMPERATURE_MAX = 2;
export const CHAT_SENT_BYTES_MAX = 384 * 1024;
export const FILE_PLACEHOLDER = '{file}';
export const EVAL_PLACEHOLDER = '{eval}';
export const HELD_OUT_FLAG = '--held-out';
export const SCORES_READ = 200;
export const CHAT_CONTRACTS: readonly string[] = ['1.0'];
export const FILE_NAMES_MAX = 16;
export const MODEL_NAME_MAX = 80;
export const MODEL_PATH_MAX = 1024;
const SPACED_ENDS = /^[\s\u0085]|[\s\u0085]$/;

const ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ORDER_OUTPUT = /^orders\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/$/;

export type ChatRole = 'user' | 'assistant';
export interface ChatMessage {
	role: ChatRole;
	content: string;
}
export interface ChatSettings {
	max_tokens: number;
	temperature: number;
	top_k: number;
}
export interface ChatRequest extends ChatSettings {
	order: string;
	messages: ChatMessage[];
}

export const CHAT_DEFAULTS: ChatSettings = { max_tokens: 500, temperature: 0.8, top_k: 40 };

export function isOrderUuid(value: unknown): value is string {
	return typeof value === 'string' && ORDER_ID.test(value);
}

export function isOrderOutput(key: string): boolean {
	return ORDER_OUTPUT.test(key);
}

export function baseName(path: string): string {
	return path.split('/').pop() ?? '';
}

export function speaks(server: Pick<ModelServer, 'contract'>): boolean {
	return typeof server.contract === 'string' && CHAT_CONTRACTS.includes(server.contract);
}

export function serverFor(servers: ModelServer[], path: string): ModelServer | null {
	const name = baseName(path);
	return servers.find((s) => speaks(s) && s.loads === name) ?? null;
}

export function loadableOf(servers: ModelServer[], files: Pick<OutputFile, 'path'>[]): string[] {
	return files.filter((f) => serverFor(servers, f.path) !== null).map((f) => f.path);
}

export function modelsOfOrder(servers: ModelServer[], order: Pick<Order, 'order' | 'ended_at'>, files: OutputFile[]): StoredModel[] {
	return files.flatMap((f) => {
		const server = serverFor(servers, f.path);
		return server ? [{ source: 'order' as const, order: order.order, key: `orders/${order.order}/`, path: f.path, bytes: f.bytes, at: order.ended_at, server: server.name, name: f.name ?? f.path, named: f.named ?? 'made' }] : [];
	});
}

export function modelsOfStorage(servers: ModelServer[], objects: Pick<StoredObject, 'key' | 'bytes' | 'stored_at'>[]): StoredModel[] {
	return objects.flatMap((o) => {
		const server = serverFor(servers, o.key);
		return server ? [{ source: 'upload' as const, order: null, key: o.key, path: o.key, bytes: o.bytes, at: o.stored_at, server: server.name, name: o.key, named: 'key' as const }] : [];
	});
}

export function finishedWithOutput(orders: Order[]): Order[] {
	return orders.filter((o) => o.phase === 'ended' && o.outcome === 'finished' && o.output_state === 'stored');
}

export function withOutput(orders: Order[]): Order[] {
	return finishedWithOutput(orders).slice(0, MODELS_LISTED);
}

export function namesToAsk(files: string[]): { names: string[]; cut: boolean } {
	const named = [...new Set(files)].filter((n) => n.length > 0 && !n.includes('/') && n !== '.' && n !== '..');
	const all = named.filter((n) => n.length <= 256 && !n.includes(',') && !SPACED_ENDS.test(n));
	return { names: all.slice(0, FILE_NAMES_MAX), cut: all.length > FILE_NAMES_MAX || all.length < named.length };
}

export function loadNamesOf(servers: ModelServer[]): { names: string[]; cut: boolean } {
	return namesToAsk(servers.filter(speaks).map((s) => s.loads));
}

export function modelsOfOutputs(servers: ModelServer[], orders: Order[], outputs: Pick<StoredOutput, 'order' | 'files' | 'files_truncated'>[]): { models: StoredModel[]; whole: boolean } {
	const byOrder = new Map(outputs.map((o) => [o.order, o]));
	let whole = true;
	const models = withOutput(orders).flatMap((o) => {
		const out = byOrder.get(o.order);
		if (!out || !Array.isArray(out.files)) {
			whole = false;
			return [];
		}
		if (out.files_truncated !== false) whole = false;
		return modelsOfOrder(servers, o, out.files);
	});
	return { models, whole };
}

export function loadedOf(orders: Order[]): Order | null {
	return orders.find((o) => o.phase !== 'ended' && typeof o.port === 'number') ?? null;
}

export function endedLoadsOf(orders: Order[]): string[] {
	return orders.filter((o) => o.phase === 'ended' && typeof o.port === 'number').map((o) => o.order);
}

export function fileOf(model: Pick<StoredModel, 'source' | 'order' | 'path' | 'key'>): string {
	return model.source === 'order' ? `${INPUT_ROOT}orders/${model.order}/${model.path}` : `${INPUT_ROOT}${model.key}`;
}

export function argsOf(server: Pick<ModelServer, 'args'>, file: string): string[] {
	return server.args.map((a) => (a === FILE_PLACEHOLDER ? file : a));
}

export interface Scale {
	evalKey: string;
	heldOut: number;
}

function once(args: string[], placeholder: string): boolean {
	return args.filter((a) => a === placeholder).length === 1;
}

export function scores(scorer: Pick<ModelScorer, 'args' | 'measures'>): boolean {
	return Array.isArray(scorer.args) && once(scorer.args, FILE_PLACEHOLDER) && once(scorer.args, EVAL_PLACEHOLDER) && once(scorer.args, HELD_OUT_FLAG) && isShare(Number(scorer.args[scorer.args.indexOf(HELD_OUT_FLAG) + 1])) && Array.isArray(scorer.measures) && (scorer.measures[0]?.better ?? null) !== null;
}

export function shareOf(percent: number): number {
	return Number((percent / 100).toPrecision(12));
}

export function percentOf(share: number): number {
	return Number((share * 100).toPrecision(12));
}

export function scorerFor(scorers: ModelScorer[], path: string): ModelScorer | null {
	const name = baseName(path);
	return scorers.find((s) => scores(s) && s.loads === name) ?? null;
}

export function measureOf(scorers: ModelScorer[], path: string): TemplateMeasure | null {
	return scorerFor(scorers, path)?.measures[0] ?? null;
}

export function holdsScore(placed: string | null, listed: boolean, ended: boolean, unnamed: boolean): boolean {
	return (placed !== null && !listed && !ended) || unnamed;
}

export function isShare(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1;
}

export function heldOutOf(scorer: Pick<ModelScorer, 'args'>): number {
	const at = scorer.args.indexOf(HELD_OUT_FLAG);
	const share = at >= 0 ? Number(scorer.args[at + 1]) : NaN;
	return isShare(share) ? share : 1;
}

export function scoreArgs(scorer: Pick<ModelScorer, 'args'>, file: string, scale: Scale): string[] {
	return scorer.args.map((a, i) => (a === FILE_PLACEHOLDER ? file : a === EVAL_PLACEHOLDER ? `${INPUT_ROOT}${scale.evalKey}` : i > 0 && scorer.args[i - 1] === HELD_OUT_FLAG ? String(scale.heldOut) : a));
}

export function evalDefaultOf(templates: Pick<OrderTemplate, 'arguments'>[]): string | null {
	const input = templates.flatMap((t) => t.arguments ?? []).find((a) => a.type === 'input' && a.default.startsWith(INPUT_ROOT));
	return input ? input.default.slice(INPUT_ROOT.length) : null;
}

export function scaleOf(scores: ModelScore[], fallback: Scale | null): Scale | null {
	const newest = scores.find((s) => s.eval_key !== null && isShare(s.held_out));
	return newest ? { evalKey: newest.eval_key!, heldOut: newest.held_out! } : fallback;
}

export function evalKeysOf(scores: ModelScore[]): string[] {
	return [...new Set(scores.flatMap((s) => (s.eval_key ? [s.eval_key] : [])))];
}

function scoresModel(score: ModelScore, model: Pick<StoredModel, 'source' | 'order' | 'path' | 'key'>): boolean {
	return model.source === 'order' ? score.model_order === model.order && score.model_path === model.path : score.model_key === model.key;
}

export interface ModelScoreOn {
	value: number | null;
	at: string | null;
	running: string | null;
	failed: string | null;
}

export function scoreOn(scores: ModelScore[], model: Pick<StoredModel, 'source' | 'order' | 'path' | 'key'>, scale: Scale, measure: string): ModelScoreOn {
	const on = scores.filter((s) => scoresModel(s, model) && s.eval_key === scale.evalKey && s.held_out === scale.heldOut);
	const running = on.find((s) => s.phase !== 'ended')?.order ?? null;
	const scored = on.find((s) => s.phase === 'ended' && typeof s.measures?.[measure] === 'number');
	const last = on.find((s) => s.phase === 'ended');
	return { value: scored ? (scored.measures[measure] ?? null) : null, at: scored?.ended_at ?? null, running, failed: last && last !== scored ? last.order : null };
}

export interface Rank {
	group: number;
	value: number;
	better: 'higher' | 'lower';
}

const sameMeasure = (a: TemplateMeasure | undefined, b: TemplateMeasure | undefined) => !!a && !!b && a.name === b.name && a.better === b.better;

export function sharedMeasure(scorers: ModelScorer[]): TemplateMeasure | null {
	const first = scorers[0]?.measures[0];
	return first && scorers.every((s) => sameMeasure(s.measures[0], first)) ? first : null;
}

export function rankOf(scorers: ModelScorer[], path: string, value: number | null): Rank | null {
	const first = scorerFor(scorers, path)?.measures[0];
	const better = first?.better ?? null;
	return first && better && value !== null ? { group: scorers.findIndex((s) => sameMeasure(s.measures[0], first)), value, better } : null;
}

export function byScore<T>(items: T[], rank: (item: T) => Rank | null): T[] {
	const keyed = items.map((item, i) => {
		const r = rank(item);
		return { item, i, r, v: r === null ? 0 : r.better === 'higher' ? -r.value : r.value };
	});
	return keyed
		.sort((a, b) => (a.r === null ? (b.r === null ? a.i - b.i : 1) : b.r === null ? -1 : a.r.group - b.r.group || a.v - b.v || a.i - b.i))
		.map((x) => x.item);
}

export function isLocalHost(hostname: string): boolean {
	return hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.test');
}

export function endpointFault(endpoint: string, order: string, gatewayDomain = ''): string | null {
	let url: URL;
	try {
		url = new URL(endpoint);
	} catch {
		return 'its endpoint is not an address';
	}
	if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalHost(url.hostname))) return 'its endpoint is not https';
	if (url.username || url.password || url.search || url.hash) return 'its endpoint carries more than an address';
	if (url.hostname.split('.')[0] !== order) return 'its endpoint does not name the order';
	if (!gatewayDomain && !isLocalHost(url.hostname)) return 'WINDLET_GATEWAY_DOMAIN is not set, so only a local endpoint is trusted';
	if (gatewayDomain && url.hostname !== `${order}.${gatewayDomain.toLowerCase()}`) return 'its endpoint is not on the gateway';
	return null;
}

export function cutText(text: string, most: number): string {
	const whole = text.toWellFormed();
	if (whole.length <= most) return whole;
	const cut = whole.slice(0, most);
	return cut.isWellFormed() ? cut : cut.slice(0, -1);
}

export function endedUnasked(ended: boolean, shown: boolean, stopped: boolean): boolean {
	return ended && !shown && !stopped;
}

export function placedEnded(order: string): string {
	return `The model's order ended before it showed here: its page says why, order ${order}.`;
}

export function sentBytes(messages: ChatMessage[]): number {
	return new TextEncoder().encode(JSON.stringify(messages)).byteLength;
}

export function historyToSend(messages: ChatMessage[]): ChatMessage[] {
	const encoder = new TextEncoder();
	const tail = messages.slice(-CHAT_MESSAGES_MAX);
	let bytes = 2;
	let from = tail.length;
	while (from > 0) {
		const next = encoder.encode(JSON.stringify(tail[from - 1])).byteLength + 1;
		if (bytes + next > CHAT_SENT_BYTES_MAX) break;
		bytes += next;
		from--;
	}
	const kept = tail.slice(from);
	const first = kept.findIndex((m) => m.role === 'user');
	return first < 0 ? [] : kept.slice(first);
}

export function placedOver(placed: string | null, endedOnStream: boolean, endedLoads: string[]): boolean {
	return placed !== null && (endedOnStream || endedLoads.includes(placed));
}

export function placing(placed: string | null, loaded: string | null, ended: boolean): boolean {
	return placed !== null && loaded !== placed && !ended;
}

export function holdsLoad(placed: string | null, loaded: string | null, ended: boolean, unnamed: boolean): boolean {
	return placing(placed, loaded, ended) || (unnamed && loaded === null);
}

function inRange(value: unknown, low: number, high: number, whole: boolean): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high && (!whole || Number.isInteger(value));
}

export function chatOf(body: unknown): ChatRequest | string {
	if (!body || typeof body !== 'object' || Array.isArray(body)) return 'The request is not a message to a model.';
	const { order, messages, max_tokens, temperature, top_k } = body as Record<string, unknown>;
	if (!isOrderUuid(order)) return 'order is the id of the order that loaded the model.';
	if (!Array.isArray(messages) || messages.length < 1 || messages.length > CHAT_MESSAGES_MAX) return `messages are 1 to ${CHAT_MESSAGES_MAX} messages.`;
	const clean: ChatMessage[] = [];
	for (const m of messages) {
		if (!m || typeof m !== 'object') return 'Each message has a role and its content.';
		const { role, content } = m as Record<string, unknown>;
		if (role !== 'user' && role !== 'assistant') return "A message's role is user or assistant.";
		if (typeof content !== 'string' || content.length > CHAT_CONTENT_MAX || !content.isWellFormed()) return `A message is text of at most ${CHAT_CONTENT_MAX} characters.`;
		clean.push({ role, content });
	}
	if (clean.at(-1)?.role !== 'user' || !clean.at(-1)?.content.trim()) return 'The last message is yours, and says something.';
	if (sentBytes(clean) > CHAT_SENT_BYTES_MAX) return `The conversation sent is at most ${CHAT_SENT_BYTES_MAX / 1024} KiB: start a new one.`;
	if (!inRange(max_tokens, 1, CHAT_TOKENS_MAX, true)) return `Length is a whole number from 1 to ${CHAT_TOKENS_MAX}.`;
	if (!inRange(temperature, 0, CHAT_TEMPERATURE_MAX, false)) return `Temperature is from 0 to ${CHAT_TEMPERATURE_MAX}.`;
	if (!inRange(top_k, 1, CHAT_TOP_K_MAX, true)) return `Top-k is a whole number from 1 to ${CHAT_TOP_K_MAX}.`;
	return { order, messages: clean, max_tokens, temperature, top_k };
}

export function replyOf(answer: unknown): string | null {
	const content = (answer as { choices?: { message?: { content?: unknown } }[] } | null)?.choices?.[0]?.message?.content;
	return typeof content === 'string' ? content : null;
}
