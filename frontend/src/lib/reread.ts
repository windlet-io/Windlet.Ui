export class Reread<T> {
	private inFlight = false;
	private again = false;

	constructor(
		private readonly read: () => Promise<T>,
		private readonly apply: (data: T) => void,
		private readonly failed: (err: unknown) => void
	) {}

	async request(): Promise<void> {
		if (this.inFlight) {
			this.again = true;
			return;
		}
		this.inFlight = true;
		try {
			do {
				this.again = false;
				try {
					this.apply(await this.read());
				} catch (err) {
					this.failed(err);
				}
			} while (this.again);
		} finally {
			this.inFlight = false;
		}
	}
}

export function newRunEdges(seen: number, edges: number): number | null {
	return edges > seen ? edges : null;
}
