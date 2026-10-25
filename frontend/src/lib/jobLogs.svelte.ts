import type { JobLogLine, JobLogs } from './apiTypes';
import { fetchOwn, OwnFetchError } from './fetchOwn';
import { caughtUp, FOLLOW_WAIT_SECONDS, LOGS_PAGE, mergeLines, readAll, readEarlier, SHOWN_LINES, whenUnread, type PageReader } from './jobLogs';
import { recheckSession } from './state/session.svelte';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class LogsFollower {
	lines = $state<JobLogLine[]>([]);
	next = $state(-1);
	complete = $state(false);
	dropped = $state(0);
	keptUntil = $state<string | null>(null);
	loading = $state(true);
	error = $state('');
	stopped = $state(false);

	readonly #path: () => string;
	readonly #onLines: (tail: boolean) => void;
	readonly #pause: (ms: number) => Promise<void>;
	#alive = true;
	#tailed = false;
	#following = false;

	constructor(path: () => string, onLines: (tail: boolean) => void = () => {}, pause: (ms: number) => Promise<void> = sleep) {
		this.#path = path;
		this.#onLines = onLines;
		this.#pause = pause;
	}

	readonly page: PageReader = (after, limit) => fetchOwn<JobLogs>(`${this.#path()}?after=${after}&limit=${limit}`);

	async start(): Promise<void> {
		this.stopped = false;
		if (!this.#tailed) {
			this.loading = true;
			const tail = await this.#read(`${this.#path()}?from=end&limit=${LOGS_PAGE}`);
			this.loading = false;
			if (!tail) return;
			this.#tailed = true;
			this.#take(tail, true);
			this.#onLines(true);
		}
		await this.#follow();
	}

	again(): Promise<void> {
		this.error = '';
		return this.start();
	}

	dispose(): void {
		this.#alive = false;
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

	#take(page: JobLogs, tail = false) {
		this.lines = mergeLines(this.lines, page.lines);
		if (page.lines.length > 0) this.next = Math.max(this.next, page.next);
		this.complete = caughtUp(page, LOGS_PAGE, tail);
		this.dropped = page.dropped_bytes;
		this.keptUntil = page.kept_until;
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

	async #follow() {
		if (this.#following) return;
		this.#following = true;
		try {
			while (this.#alive && !this.complete && !this.stopped) {
				const page = await this.#read(`${this.#path()}?after=${this.next}&limit=${LOGS_PAGE}&wait=${FOLLOW_WAIT_SECONDS}`);
				if (!page) return;
				this.#take(page);
				if (page.lines.length > 0) this.#onLines(false);
				if (page.lines.length === 0 && !page.complete) await this.#pause(2000);
			}
		} finally {
			this.#following = false;
		}
	}
}
