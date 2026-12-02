import type { JobLogs } from './apiTypes';
import { fetchOwn } from './fetchOwn';
import type { HeardLogs } from './jobLogs';
import { LogsFollower } from './jobLogs.svelte';
import { emptyMetrics, keepLines, takeMetrics, type MetricsRead } from './metrics';

export class OrderMetrics {
	read = $state.raw<MetricsRead>(emptyMetrics());
	keptUntil = $state<string | null>(null);
	keptError = $state('');
	readonly logs: LogsFollower;
	readonly #trainingPath: () => string;
	#kept = false;
	#disposed = false;

	constructor(path: () => string, trainingPath: () => string) {
		this.#trainingPath = trainingPath;
		this.logs = new LogsFollower(path, undefined, undefined, {
			fromStart: true,
			onTaken: (lines) => {
				this.read = takeMetrics(this.read, lines);
			}
		});
	}

	async resume(heard: HeardLogs | undefined): Promise<void> {
		void this.#readKept();
		if (!this.logs.stopped) return;
		await this.logs.again();
		this.logs.hear(heard);
	}

	dispose(): void {
		this.#disposed = true;
	}

	async #readKept(): Promise<void> {
		if (this.#kept || this.#disposed) return;
		this.#kept = true;
		let after = -1;
		try {
			for (;;) {
				const page = await fetchOwn<JobLogs>(`${this.#trainingPath()}?after=${after}&limit=2000`);
				if (this.#disposed) return;
				this.keptError = '';
				this.read = keepLines(this.read, page.lines);
				if (!page.complete || page.lines.some((l) => l.text !== '')) this.keptUntil = page.kept_until;
				if (page.complete || page.lines.length === 0 || page.next <= after) {
					this.#kept = page.complete || this.keptUntil !== null;
					return;
				}
				after = page.next;
			}
		} catch (err) {
			this.#kept = false;
			this.keptError = err instanceof Error ? err.message : 'Could not read the training.';
		}
	}
}
