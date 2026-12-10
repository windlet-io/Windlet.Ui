import { describe, expect, it } from 'vitest';
import type { ModelScore, StoredOutput, TrainingRun } from './apiTypes';
import { evalName, modelName, ordersToRead, ownModelsOf, scoreOf } from './ownModels';

const score = (id: string, model: string | null, data: string, val_loss: number, scorer: string | null = null): ModelScore => ({ order: id, scorer, image: 'registry.windlet.io/t/synion-finetune:resume-1@sha256:61b2', model_order: model, model_path: null, model_key: null, eval_key: data, held_out: null, phase: 'ended', outcome: 'finished', queued_at: '', ended_at: null, measures: { val_loss, loss: 9 } });
const output = (id: string, read_by: string[]): StoredOutput => ({ order: id, bytes: 1, files: [{ path: 'peft/adapter_config.json', bytes: 1 }], image: 'registry.windlet.io/t/synion-finetune:1', args: ['--epochs', '1'], inputs: [`data/synion/${id}/`, 'orders/x/'], read_by, stored_at: '2026-12-09T19:10:00Z' });
const run = (id: string, steps: number[], best: number | null): TrainingRun => ({ order: id, template: null, name: id, arguments: [], phase: 'ended', outcome: 'finished', queued_at: '', ended_at: null, points: steps.map((step) => ({ step, values: { val_loss: best ?? 0 } })), best: best === null ? null : { step: steps.at(-1) ?? 0, value: best }, cut: false });

describe("a team's own models (Windlet.Ui#272)", () => {
	const scores = [
		score('score-cam', 'cam', 'data/synion/pilot-eval/', 1.164),
		score('score-pilot', 'pilot', 'data/synion/pilot-eval/', 0.85),
		score('score-pilot-blog', 'pilot', 'data/synion/blog-eval/', 2.86),
		score('catalogue', 'cam', 'shakespeare.txt', 0.1, 'couch-score'),
		score('base-pilot', null, 'data/synion/pilot-eval/', 1.196),
		score('base-pilot-again', null, 'data/synion/pilot-eval/', 1.3),
		score('base-blog', null, 'data/synion/blog-eval/', 2.95)
	];
	const outputs = [output('score-pilot-blog', []), output('score-pilot', []), output('pilot', ['score-pilot-blog', 'score-pilot']), output('score-cam', []), output('blog', ['pilot']), output('cam', ['score-cam', 'blog', 'chat']), output('base-pilot', []), output('base-blog', [])];
	const runs = [run('cam', [], null), run('pilot', [0, 24, 115], 0.8497), run('blog', [0, 50], 2.81)];
	const own = ownModelsOf(outputs, scores, runs);

	it('lists the runs that trained, and leaves out those get-model-scores lists as a team own score (Windlet.Ui#262)', () => {
		expect(own.models.map((m) => m.order)).toEqual(['pilot', 'blog', 'cam']);
	});

	it('names under each model the runs that read it: measured on which data, continued from it, or only read it', () => {
		const cam = own.models.find((m) => m.order === 'cam')!;
		expect(cam.readers).toEqual([
			{ order: 'score-cam', data: 'data/synion/pilot-eval/', measured: true, best: 1.164 },
			{ order: 'blog', data: null, measured: false, continued: true, best: 2.81 },
			{ order: 'chat', data: null, measured: false, continued: false, best: null }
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

	it('puts a run that read no model on the score table as its image’s base, the newest score of each data, not as a model (Windlet.Ui#274)', () => {
		expect(own.bases).toEqual([{ image: 'registry.windlet.io/t/synion-finetune:resume-1@sha256:61b2', scores: { 'data/synion/pilot-eval/': 1.196, 'data/synion/blog-eval/': 2.95 } }]);
		expect(own.models.map((m) => m.order)).not.toContain('base-pilot');
	});

	it('gives a base its own column on data no model was measured on, one row per image, and skips a base score it cannot place', () => {
		const img = (image: string, data: string | null, val_loss: number | string, id: string): ModelScore => ({ ...score(id, null, data ?? '', 0), image, eval_key: data, measures: { val_loss } as unknown as Record<string, number> });
		const alone = ownModelsOf([], [img('r/t/x:1', 'data/only-base/', 1.5, 'a'), img('r/t/x:2', 'data/only-base/', 1.7, 'b'), img('r/t/x:1', null, 1, 'c'), img('r/t/x:1', 'data/odd/', 'n/a', 'd'), { ...img('r/t/x:1', 'data/no-image/', 1, 'e'), image: undefined }], []);
		expect(alone.evals).toEqual(['data/only-base/']);
		expect(alone.bases).toEqual([
			{ image: 'r/t/x:1', scores: { 'data/only-base/': 1.5 } },
			{ image: 'r/t/x:2', scores: { 'data/only-base/': 1.7 } }
		]);
	});

	it('names a model by the data it trained on, else its image (Windlet.Ui#275)', () => {
		const pilot = own.models.find((m) => m.order === 'pilot')!;
		expect(modelName(pilot)).toBe('pilot');
		expect(modelName({ ...pilot, data: null })).toBe('synion-finetune:1');
	});

	it('names data by its last part', () => {
		expect(evalName('data/synion/20261209-windlet-pilot-eval/')).toBe('20261209-windlet-pilot-eval');
		expect(evalName('data/eval.jsonl')).toBe('eval.jsonl');
		expect(evalName('')).toBe('no data');
	});

	it('lists nothing for an output with no adapter', () => {
		expect(ownModelsOf([{ order: 'x', bytes: 1, files: [], read_by: [] }], [], []).models).toEqual([]);
		expect(ordersToRead(outputs, scores)).toEqual({ ids: ['pilot', 'blog', 'cam'], cut: false });
	});
});
