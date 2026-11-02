export type Dock = 'bottom' | 'left' | 'right';

export interface ConsoleItem {
	kind: 'said' | 'reply' | 'step';
	text?: string;
	id?: string;
	tool?: string;
	args?: Record<string, unknown>;
	answer?: string;
	label?: string;
	ok?: boolean;
}

export interface Approval {
	id: string;
	schema: string;
	warning: string;
}

export type Live = { kind: 'said'; text: string } | { kind: 'reply'; text: string } | { kind: 'step'; id: string; label: string; state: 'running' | 'done' | 'failed' };

export interface Placement {
	dock: Dock;
	bottom: number;
	side: number;
	maximized: boolean;
}

export interface Conversation {
	accountId: string;
	items: ConsoleItem[];
	approval: Approval | null;
}

const PLACE_KEY = 'windlet-console-place';
const TALK_KEY = 'windlet-console-conversation';
const OPEN_KEY = 'windlet-console-open';

function read<T extends object>(storage: () => Storage, key: string, fallback: T): T {
	try {
		const raw = storage().getItem(key);
		return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
	} catch {
		return fallback;
	}
}

function keep(storage: () => Storage, key: string, value: unknown): void {
	try {
		storage().setItem(key, JSON.stringify(value));
	} catch {
		// a private window or a full store: the panel still works while the page is open
	}
}

const local = () => localStorage;
const session = () => sessionStorage;

class ConsoleState {
	#open = $state(read(session, OPEN_KEY, { open: false }).open);
	#placement = $state<Placement>(read(local, PLACE_KEY, { dock: 'bottom', bottom: 320, side: 420, maximized: false }));
	#talk = $state<Conversation>(read(session, TALK_KEY, { accountId: '', items: [], approval: null }));
	live = $state<Live[]>([]);
	busy = $state(false);
	error = $state('');

	get open() {
		return this.#open;
	}
	set open(open: boolean) {
		this.#open = open;
		keep(session, OPEN_KEY, { open });
	}

	get placement() {
		return this.#placement;
	}
	set placement(placement: Placement) {
		this.#placement = placement;
		keep(local, PLACE_KEY, placement);
	}

	get talk() {
		return this.#talk;
	}
	set talk(talk: Conversation) {
		this.#talk = talk;
		keep(session, TALK_KEY, talk);
	}
}

export const consoleView = new ConsoleState();
