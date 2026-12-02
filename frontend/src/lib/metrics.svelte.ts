import type { JobTraining } from './apiTypes';
import { fetchOwn } from './fetchOwn';
import type { HeardLogs } from './jobLogs';
import { LogsFollower } from './jobLogs.svelte';
import { emptyMetrics, keepLines, takeMetrics, type MetricsRead } from './metrics';

export class OrderMetrics {
	read = $state.raw<MetricsRead>(emptyMetrics());
	readonly logs: LogsFollower;
	readonly #trainingPath: () => string;
	#kept = false;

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

	async #readKept(): Promise<void> {
		if (this.#kept) return;
		this.#kept = true;
		let after = -1;
		try {
			for (;;) {
				const page = await fetchOwn<JobTraining>(`${this.#trainingPath()}?after=${after}&limit=2000`);
				this.read = keepLines(this.read, page.lines);
				if (page.complete || page.lines.length === 0) return;
				after = page.next;
			}
		} catch {
			this.#kept = false;
		}
	}
}
