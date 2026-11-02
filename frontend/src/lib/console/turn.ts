import { consoleView, type ConsoleItem, type Live } from '#lib/state/console.svelte.js';

const MAX_SENT = 400_000;

let controller: AbortController | null = null;

export interface TurnInput {
	say?: string;
	decision?: { id: string; allow: boolean };
}

export async function runTurn(accountId: string, input: TurnInput = {}): Promise<void> {
	if (consoleView.busy || !accountId) return;
	if (consoleView.talk.accountId !== accountId) consoleView.talk = { accountId, items: [], approval: null };
	const items = recent(consoleView.talk.items);

	consoleView.busy = true;
	consoleView.error = '';
	consoleView.live = input.say ? [{ kind: 'said', text: input.say }] : [];
	consoleView.talk = { ...consoleView.talk, approval: null };
	controller = new AbortController();
	try {
		const res = await fetch(`/accounts/${encodeURIComponent(accountId)}/console`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
			body: JSON.stringify({ items, say: input.say, decision: input.decision, page: pageOf(window.location) }),
			signal: controller.signal
		});
		if (!res.ok || !res.body) {
			consoleView.error = await refusal(res);
			return;
		}
		await readEvents(res.body, (name, data) => {
			if (consoleView.talk.accountId === accountId) applyEvent(name, data);
		});
	} catch (err) {
		if (!(err instanceof DOMException && err.name === 'AbortError')) consoleView.error = 'The Console could not be reached. Try again in a moment.';
	} finally {
		consoleView.busy = false;
		controller = null;
		if (consoleView.talk.accountId === accountId) keepWhatWasSaid();
		consoleView.live = consoleView.live.filter((s) => s.kind !== 'step' || s.state !== 'running');
	}
}

export function keepWhatWasSaid(): void {
	const said = consoleView.live.flatMap((s): ConsoleItem[] => (s.kind === 'step' ? [] : [{ kind: s.kind, text: s.text }]));
	if (said.length === 0) return;
	const last = consoleView.talk.items[consoleView.talk.items.length - 1];
	if (last?.kind === 'step' && last.answer === undefined) return;
	consoleView.talk = { ...consoleView.talk, items: [...consoleView.talk.items, ...said] };
	consoleView.live = consoleView.live.filter((s) => s.kind === 'step');
}

export function pageOf(at: Pick<Location, 'pathname' | 'hash'>): { path: string } {
	return { path: `${at.pathname}${at.hash}` };
}

export function stopTurn(): void {
	controller?.abort();
}

export function applyEvent(name: string, data: Record<string, unknown>): void {
	switch (name) {
		case 'reply': {
			const last = consoleView.live[consoleView.live.length - 1];
			const delta = String(data.delta ?? '');
			consoleView.live = last?.kind === 'reply' ? [...consoleView.live.slice(0, -1), { kind: 'reply', text: last.text + delta }] : [...consoleView.live, { kind: 'reply', text: delta }];
			break;
		}
		case 'step':
			consoleView.live = [...consoleView.live, { kind: 'step', id: String(data.id), label: String(data.label ?? data.tool ?? ''), state: 'running' }];
			break;
		case 'answer':
			consoleView.live = consoleView.live.map((s): Live => (s.kind === 'step' && s.id === data.id ? { ...s, state: data.ok ? 'done' : 'failed' } : s));
			break;
		case 'approve':
			consoleView.talk = { ...consoleView.talk, approval: { id: String(data.id), schema: String(data.schema ?? ''), warning: String(data.warning ?? '') } };
			break;
		case 'items':
			consoleView.talk = { ...consoleView.talk, items: mergeItems(consoleView.talk.items, (data.items as ConsoleItem[]) ?? []) };
			consoleView.live = [];
			break;
		case 'error':
			consoleView.error = String(data.message ?? 'The Console stopped.');
			break;
	}
}

export function recent(items: ConsoleItem[], limit = MAX_SENT): ConsoleItem[] {
	let size = 0;
	let from = items.length;
	while (from > 0) {
		size += JSON.stringify(items[from - 1]).length;
		if (size > limit && from < items.length) break;
		from--;
	}
	return items.slice(from);
}

export function mergeItems(items: ConsoleItem[], added: ConsoleItem[]): ConsoleItem[] {
	const next = [...items];
	for (const item of added) {
		const at = item.id ? next.findIndex((i) => i.id === item.id) : -1;
		if (at >= 0) next[at] = item;
		else next.push(item);
	}
	return next;
}

export async function readEvents(body: ReadableStream<Uint8Array>, on: (name: string, data: Record<string, unknown>) => void): Promise<void> {
	const reader = body.getReader();
	const decoder = new TextDecoder();
	let buffer = '';
	for (;;) {
		const { value, done } = await reader.read();
		if (done) break;
		buffer += decoder.decode(value, { stream: true }).replace(/\r\n?/g, '\n');
		let cut: number;
		while ((cut = buffer.indexOf('\n\n')) >= 0) {
			const block = buffer.slice(0, cut);
			buffer = buffer.slice(cut + 2);
			let name = '';
			const data: string[] = [];
			for (const line of block.split('\n')) {
				if (line.startsWith('event: ')) name = line.slice(7);
				else if (line.startsWith('data: ')) data.push(line.slice(6));
			}
			if (!name || data.length === 0) continue;
			try {
				on(name, JSON.parse(data.join('\n')) as Record<string, unknown>);
			} catch {
				continue;
			}
		}
	}
}

async function refusal(res: Response): Promise<string> {
	const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
	if (body?.error) return String(body.error);
	return res.status === 401 ? 'Your session has ended. Sign in again to use the Console.' : 'The Console could not answer just now.';
}
