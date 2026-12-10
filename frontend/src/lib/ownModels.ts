import type { Order, StoredOutput, TrainingRun } from './apiTypes';

export const PEFT_CONFIG = 'adapter_config.json';
export const OWN_RUNS_READ = 60;
export const OWN_ORDERS_READ = 500;

export interface OwnReader {
	order: string;
	data: string | null;
	measured: boolean;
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

const readsAnOrder = (input: string) => input.startsWith('orders/');

function dataOf(order: Order | undefined): string | null {
	if (!order) return null;
	return (order.inputs ?? []).filter((i) => !readsAnOrder(i)).join(', ');
}

export function ownModelsOf(outputs: StoredOutput[], orders: Order[], runs: TrainingRun[], incomplete = false): OwnModels {
	const orderOf = new Map(orders.map((o) => [o.order, o]));
	const runOf = new Map(runs.map((r) => [r.order, r]));
	const measured = (id: string) => (orderOf.get(id)?.inputs ?? []).some(readsAnOrder) && (runOf.get(id)?.points.length ?? 0) <= 1;
	const models = outputs
		.filter((o) => (o.files ?? []).length > 0 && !measured(o.order))
		.map((o) => ({
			order: o.order,
			image: o.image ?? null,
			args: o.args ?? [],
			stored_at: o.stored_at ?? null,
			best: runOf.get(o.order)?.best ?? null,
			readers: (o.read_by ?? []).map((id) => ({ order: id, data: dataOf(orderOf.get(id)), measured: measured(id), best: runOf.get(id)?.best?.value ?? null }))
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

export function ordersToRead(outputs: StoredOutput[]): { ids: string[]; cut: boolean } {
	const wanted = [...new Set(outputs.filter((o) => (o.files ?? []).length > 0).flatMap((o) => [o.order, ...(o.read_by ?? [])]))];
	return { ids: wanted.slice(0, OWN_RUNS_READ), cut: wanted.length > OWN_RUNS_READ };
}
