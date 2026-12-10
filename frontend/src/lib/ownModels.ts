import type { ModelScore, StoredOutput, TrainingRun } from './apiTypes';

export const PEFT_CONFIG = 'adapter_config.json';
export const OWN_RUNS_READ = 60;
export const OWN_ORDERS_READ = 500;
export const OWN_SCORES_READ = 200;

export interface OwnReader {
	order: string;
	data: string | null;
	measured: boolean;
	continued?: boolean;
	best: number | null;
}

export interface OwnModel {
	order: string;
	image: string | null;
	args: string[];
	stored_at: string | null;
	best: { step: number; value: number } | null;
	readers: OwnReader[];
}

export interface OwnModels {
	models: OwnModel[];
	evals: string[];
	incomplete: boolean;
}

const OWN_MEASURE = 'val_loss';

export function ownModelsOf(outputs: StoredOutput[], scores: ModelScore[], runs: TrainingRun[], incomplete = false): OwnModels {
	const scoreOn = new Map(scores.filter((s) => s.scorer === null).map((s) => [s.order, s]));
	const runOf = new Map(runs.map((r) => [r.order, r]));
	const adapters = outputs.filter((o) => (o.files ?? []).length > 0 && !scoreOn.has(o.order));
	const trained = new Set(adapters.map((o) => o.order));
	const readerOf = (id: string): OwnReader => {
		const score = scoreOn.get(id);
		if (score) return { order: id, data: score.eval_key, measured: true, best: score.measures?.[OWN_MEASURE] ?? null };
		return { order: id, data: null, measured: false, continued: trained.has(id), best: runOf.get(id)?.best?.value ?? null };
	};
	const models = adapters.map((o) => ({
		order: o.order,
		image: o.image ?? null,
		args: o.args ?? [],
		stored_at: o.stored_at ?? null,
		best: runOf.get(o.order)?.best ?? null,
		readers: (o.read_by ?? []).map(readerOf)
	}));
	const evals = [...new Set(models.flatMap((m) => m.readers.filter((r) => r.measured && r.best !== null && r.data !== null).map((r) => r.data!)))].sort();
	return { models, evals, incomplete };
}

export function scoreOf(model: OwnModel, data: string): number | null {
	return model.readers.find((r) => r.measured && r.data === data && r.best !== null)?.best ?? null;
}

export function evalName(data: string): string {
	const parts = data.split('/').filter((p) => p.length > 0);
	return parts.at(-1) ?? 'no data';
}

export function ordersToRead(outputs: StoredOutput[], scores: ModelScore[]): { ids: string[]; cut: boolean } {
	const scored = new Set(scores.filter((s) => s.scorer === null).map((s) => s.order));
	const wanted = outputs.filter((o) => (o.files ?? []).length > 0 && !scored.has(o.order)).map((o) => o.order);
	return { ids: wanted.slice(0, OWN_RUNS_READ), cut: wanted.length > OWN_RUNS_READ };
}
