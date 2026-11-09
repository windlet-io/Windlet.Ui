import type { HeardLogs } from './jobLogs';
import { LogsFollower } from './jobLogs.svelte';
import { emptyMetrics, takeMetrics, type MetricsRead } from './metrics';

export class OrderMetrics {
	read = $state.raw<MetricsRead>(emptyMetrics());
	readonly logs: LogsFollower;

	constructor(path: () => string) {
		this.logs = new LogsFollower(path, undefined, undefined, {
			fromStart: true,
			onTaken: (lines) => {
				this.read = takeMetrics(this.read, lines);
			}
		});
	}

	async resume(heard: HeardLogs | undefined): Promise<void> {
		if (!this.logs.stopped) return;
		await this.logs.again();
		this.logs.hear(heard);
	}
}
