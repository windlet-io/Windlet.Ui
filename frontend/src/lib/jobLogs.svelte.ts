import type { JobLogLine, JobLogs } from './apiTypes';
import { fetchOwn, OwnFetchError } from './fetchOwn';
import { caughtUp, DOWNLOAD_PAGE, followOn, GAP_WAIT_SECONDS, LOGS_PAGE, mergeLines, readAll, readEarlier, SHOWN_LINES, whenUnread, type HeardLogs, type PageReader } from './jobLogs';
import { recheckSession } from './state/session.svelte';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface FollowOptions {
	fromStart?: boolean;
	onTaken?: (lines: JobLogLine[]) => void;
}

export class LogsFollower {
	lines = $state<JobLogLine[]>([]);
	next = $state(-1);
	complete = $state(false);
	dropped = $state(0);
	keptUntil = $state<string | null>(null);
	letGo = $state(false);
	loading = $state(true);
	error = $state('');
	stopped = $state(false);

	readonly #path: () => string;
	readonly #onLines: (tail: boolean) => void;
	readonly #pause: (ms: number) => Promise<void>;
	readonly #fromStart: boolean;
	readonly #onTaken: (lines: JobLogLine[]) => void;
	readonly #limit: number;
	#alive = true;
	#tailed = false;
	#catching = false;
	#catchAgain = false;
	#owed = false;
	#heard: HeardLogs | undefined;
	#want = -1;

	constructor(path: () => string, onLines: (tail: boolean) => void = () => {}, pause: (ms: number) => Promise<void> = sleep, options: FollowOptions = {}) {
		this.#path = path;
		this.#onLines = onLines;
		this.#pause = pause;
		this.#fromStart = options.fromStart ?? false;
		this.#onTaken = options.onTaken ?? (() => {});
		this.#limit = this.#fromStart ? DOWNLOAD_PAGE : LOGS_PAGE;
	}

	readonly page: PageReader = (after, limit) => fetchOwn<JobLogs>(`${this.#path()}?after=${after}&limit=${limit}`);

	async start(): Promise<void> {
		this.stopped = false;
		if (this.#tailed) return this.catchUp();
		this.loading = true;
		if (this.#fromStart) {
			this.#tailed = true;
			this.#owed = false;
			await this.catchUp();
			this.loading = false;
			return;
		}
		const tail = await this.#read(`${this.#path()}?from=end&limit=${LOGS_PAGE}`);
		this.loading = false;
		if (!tail) return;
		this.#tailed = true;
		this.#take(tail, true);
		this.#onLines(true);
		if (this.#owed) {
			this.#owed = false;
			await this.catchUp();
		}
	}

	again(): Promise<void> {
		this.error = '';
		return this.start();
	}

	dispose(): void {
		this.#alive = false;
	}

	hear(heard: HeardLogs | undefined): void {
		if (!heard || heard === this.#heard || !this.#tailed || !this.#alive || this.stopped) return;
		this.#heard = heard;
		this.dropped = Math.max(this.dropped, heard.dropped);
		const { taken, gap } = followOn(this.next, heard.lines);
		if (taken.length > 0) {
			this.#onTaken(taken);
			this.lines = mergeLines(this.lines, taken);
			this.next = taken[taken.length - 1]!.seq;
			this.#onLines(false);
		}
		const lastLine = heard.lines.at(-1)?.seq ?? -1;
		const lastHeard = Math.max(lastLine, heard.missedThrough) >= 0 ? Math.max(lastLine, heard.missedThrough) : undefined;
		if (gap || heard.missedThrough > this.next) void this.catchUp(lastHeard);
		else if (heard.last && lastHeard === undefined) void this.catchUp();
		else if (heard.last && lastHeard !== undefined && this.next >= lastHeard) this.complete = true;
	}

	async catchUp(want = -1): Promise<void> {
		if (!this.#alive) return;
		if (!this.#tailed) {
			this.#owed = true;
			return;
		}
		this.#want = Math.max(this.#want, want);
		if (this.#catching) {
			this.#catchAgain = true;
			return;
		}
		this.#catching = true;
		try {
			do {
				this.#catchAgain = false;
				while (this.#alive && !this.stopped) {
					const waiting = this.#want > this.next && !this.complete;
					const page = await this.#read(`${this.#path()}?after=${this.next}&limit=${this.#limit}${waiting ? `&wait=${GAP_WAIT_SECONDS}` : ''}`);
					if (!page) return;
					this.#take(page);
					if (page.lines.length > 0) this.#onLines(false);
					if (page.lines.length >= this.#limit) continue;
					if (!waiting || page.lines.length === 0 || this.complete || this.#want <= this.next) break;
				}
			} while (this.#catchAgain && this.#alive && !this.stopped);
			this.#lastTaken();
		} finally {
			this.#catching = false;
			this.#want = -1;
		}
	}

	ended(): Promise<void> {
		return this.complete ? Promise.resolve() : this.catchUp(this.next + 1);
	}

	readEarlier(first: number): Promise<JobLogLine[]> {
		return readEarlier(this.page, first);
	}

	keepEarlier(found: JobLogLine[]): void {
		this.lines = mergeLines(found, this.lines, SHOWN_LINES + LOGS_PAGE);
	}

	all(): Promise<JobLogLine[]> {
		return readAll(this.page);
	}

	#lastTaken() {
		const held = this.#heard;
		if (!held?.last) return;
		const top = Math.max(held.lines.at(-1)?.seq ?? -1, held.missedThrough);
		if (top >= 0 && this.next >= top) this.complete = true;
	}

	#take(page: JobLogs, tail = false) {
		const fresh = page.lines.filter((l) => l.seq > this.next);
		if (fresh.length > 0) this.#onTaken(fresh);
		this.lines = mergeLines(this.lines, page.lines);
		if (page.lines.length > 0) this.next = Math.max(this.next, page.next);
		this.complete = this.complete || caughtUp(page, tail ? LOGS_PAGE : this.#limit, tail);
		this.dropped = Math.max(this.dropped, page.dropped_bytes);
		this.keptUntil = page.kept_until;
		this.letGo = page.let_go ?? false;
	}

	async #read(url: string): Promise<JobLogs | null> {
		while (this.#alive) {
			try {
				const page = await fetchOwn<JobLogs>(url);
				this.error = '';
				return this.#alive ? page : null;
			} catch (err) {
				if (!this.#alive) return null;
				const verdict = whenUnread(err instanceof OwnFetchError ? err.status : null);
				if (verdict === 'session') {
					void recheckSession();
					this.error = 'Sign in again to follow the logs.';
					this.stopped = true;
					return null;
				}
				if (verdict === 'stop') {
					this.error = err instanceof Error ? err.message : 'Could not read the logs.';
					this.stopped = true;
					return null;
				}
				this.error = 'Lost the logs for a moment; trying again.';
				await this.#pause(5000);
			}
		}
		return null;
	}
}
