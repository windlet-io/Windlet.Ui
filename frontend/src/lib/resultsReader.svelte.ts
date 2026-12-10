import { fetchOwn } from './fetchOwn';

export class ResultsReader<T> {
	results = $state<T | null>(null);
	failed = $state(false);
	private shownFor: string | null = null;
	private asked = 0;
	private latest: Promise<boolean> = Promise.resolve(true);

	async read(url: string): Promise<boolean> {
		const n = ++this.asked;
		if (url !== this.shownFor) {
			this.shownFor = null;
			this.results = null;
			this.failed = false;
		}
		this.latest = this.fetch(n, url);
		let reading: Promise<boolean>;
		do {
			reading = this.latest;
			await reading;
		} while (reading !== this.latest);
		return reading;
	}

	private async fetch(n: number, url: string): Promise<boolean> {
		try {
			const results = await fetchOwn<T>(url);
			if (n !== this.asked) return true;
			this.results = results;
			this.failed = false;
			this.shownFor = url;
			return true;
		} catch {
			if (n === this.asked && this.shownFor !== url) this.failed = true;
			return false;
		}
	}
}
