import { describe, expect, it } from 'vitest';
import type { Order, StoredOutput, TrainingRun } from './apiTypes';
import { evalName, ownModelsOf, scoreOf } from './ownModels';

const order = (id: string, inputs: string[], args: string[] = []): Order => ({ order: id, inputs, args, image: 'registry.windlet.io/t/synion-finetune:resume-1@sha256:61b2' }) as unknown as Order;
const output = (id: string, read_by: string[]): StoredOutput => ({ order: id, bytes: 1, files: [{ path: 'peft/adapter_config.json', bytes: 1 }], image: 'registry.windlet.io/t/synion-finetune:1', args: ['--epochs', '1'], read_by, stored_at: '2026-12-09T19:10:00Z' });
const run = (id: string, steps: number[], best: number | null): TrainingRun => ({ order: id, template: null, name: id, arguments: [], phase: 'ended', outcome: 'finished', queued_at: '', ended_at: null, points: steps.map((step) => ({ step, values: { val_loss: best ?? 0 } })), best: best === null ? null : { step: steps.at(-1) ?? 0, value: best }, cut: false });

describe("a team's own models (Windlet.Ui#272)", () => {
	const orders = [
		order('cam', ['data/synion/judged/']),
		order('pilot', ['data/synion/pilot/', 'orders/blog/']),
		order('blog', ['data/synion/blog/', 'orders/cam/']),
		order('score-cam', ['data/synion/pilot-eval/', 'orders/cam/']),
		order('score-pilot', ['data/synion/pilot-eval/', 'orders/pilot/']),
		order('score-pilot-blog', ['data/synion/blog-eval/', 'orders/pilot/'])
	];
	const outputs = [output('score-pilot-blog', []), output('score-pilot', []), output('pilot', ['score-pilot-blog', 'score-pilot']), output('score-cam', []), output('blog', ['pilot']), output('cam', ['score-cam', 'blog'])];
	const runs = [run('cam', [], null), run('pilot', [0, 24, 115], 0.8497), run('blog', [0, 50], 2.81), run('score-cam', [0], 1.164), run('score-pilot', [0], 0.85), run('score-pilot-blog', [0], 2.86)];
	const own = ownModelsOf(outputs, orders, runs);

	it('lists the runs that trained, and leaves out those that only measured an earlier model', () => {
		expect(own.models.map((m) => m.order)).toEqual(['pilot', 'blog', 'cam']);
	});

	it('names under each model the runs that read it: measured on which data, or continued from it', () => {
		const cam = own.models.find((m) => m.order === 'cam')!;
		expect(cam.readers).toEqual([
			{ order: 'score-cam', data: 'data/synion/pilot-eval/', measured: true, best: 1.164 },
			{ order: 'blog', data: 'data/synion/blog/', measured: false, best: 2.81 }
		]);
		expect(cam.best).toBeNull();
		expect(own.models.find((m) => m.order === 'pilot')!.best).toEqual({ step: 115, value: 0.8497 });
	});

	it('puts every model on every data it was measured on, so they compare on one scale', () => {
		expect(own.evals).toEqual(['data/synion/blog-eval/', 'data/synion/pilot-eval/']);
		const pilot = own.models.find((m) => m.order === 'pilot')!;
		const cam = own.models.find((m) => m.order === 'cam')!;
		expect(scoreOf(pilot, 'data/synion/pilot-eval/')).toBe(0.85);
		expect(scoreOf(cam, 'data/synion/pilot-eval/')).toBe(1.164);
		expect(scoreOf(cam, 'data/synion/blog-eval/')).toBeNull();
	});

	it('names data by its last part', () => {
		expect(evalName('data/synion/20261209-windlet-pilot-eval/')).toBe('20261209-windlet-pilot-eval');
		expect(evalName('data/eval.jsonl')).toBe('eval.jsonl');
		expect(evalName('')).toBe('no data');
	});

	it('lists nothing for an output with no adapter', () => {
		expect(ownModelsOf([{ order: 'x', bytes: 1, files: [], read_by: [] }], [], []).models).toEqual([]);
	});
});
