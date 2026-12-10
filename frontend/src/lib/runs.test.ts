import { describe, expect, it } from 'vitest';
import type { Order, TemplateMeasure, TrainingRun } from './apiTypes';
import { asOwnRuns, colorOf, differingOf, firstPicks, ownRunGroups, repositoryOf, labelsOf, picksIn, runChartsOf, RUNS_COMPARED_MAX, stepsOf, templateIn, templatesOf, togglePick } from './runs';

function run(order: string, over: Partial<TrainingRun> = {}, values: Record<string, string> = {}): TrainingRun {
	const args = { '--learning-rate': '0.001', '--dropout': '0.2', '--input-data-path': '/input/shakespeare.txt', ...values };
	return {
		order,
		template: 'couch',
		name: 'shakespeare.txt',
		arguments: [
			{ flag: '--learning-rate', title: 'Learning rate', value: args['--learning-rate'] },
			{ flag: '--dropout', title: 'Dropout', value: args['--dropout'] },
			{ flag: '--input-data-path', title: 'Training text', value: args['--input-data-path'] }
		],
		phase: 'ended',
		outcome: 'finished',
		queued_at: '2026-12-07T10:00:00Z',
		ended_at: '2026-12-07T10:10:00Z',
		points: [
			{ step: 0, values: { loss: 4, val_loss: 4.1, lr: 0 } },
			{ step: 100, values: { loss: 2, val_loss: 2.2, lr: 0.001 } }
		],
		best: { step: 100, value: 2.2 },
		cut: false,
		...over
	};
}

const measures: TemplateMeasure[] = [
	{ name: 'loss', title: 'Error on the text it trains on', description: 'd', better: 'lower' },
	{ name: 'val_loss', title: 'Error on the held-back text', description: 'd', better: 'lower' },
	{ name: 'lr', title: 'Learning rate', description: 'd', better: null }
];

describe('runs side by side', () => {
	it('names each run by the arguments whose values differ', () => {
		const runs = [run('a'.repeat(36), {}, { '--learning-rate': '0.003' }), run('b'.repeat(36))];
		expect(differingOf(runs)).toEqual(['--learning-rate']);
		expect([...labelsOf(runs).values()]).toEqual(['Learning rate 0.003', 'Learning rate 0.001']);
	});

	it('joins every differing argument and shows an input by its file name', () => {
		const runs = [run('a'.repeat(36), {}, { '--dropout': '0', '--input-data-path': '/input/data/tiny.txt' }), run('b'.repeat(36))];
		expect([...labelsOf(runs).values()]).toEqual(['Dropout 0 · Training text tiny.txt', 'Dropout 0.2 · Training text shakespeare.txt']);
	});

	it('falls back to the run name, told apart by its short id, when nothing differs', () => {
		const labels = labelsOf([run('aaaaaa-1'), run('bbbbbb-2')]);
		expect([...labels.values()]).toEqual(['shakespeare.txt (aaaaaa)', 'shakespeare.txt (bbbbbb)']);
		expect([...labelsOf([run('c')]).values()]).toEqual(['shakespeare.txt']);
	});

	it('picks at most the cap and lets a pick go', () => {
		let picked: string[] = [];
		for (let i = 0; i < RUNS_COMPARED_MAX + 2; i++) picked = togglePick(picked, `o${i}`);
		expect(picked).toHaveLength(RUNS_COMPARED_MAX);
		expect(togglePick(picked, 'o0')).not.toContain('o0');
		expect(firstPicks([run('x'), run('y'), run('z')])).toEqual(['x', 'y']);
	});

	it('lays the runs over each other, one chart per measure, each run its own colour on every chart', () => {
		const slow = run('slow');
		const fast = run('fast', { points: [{ step: 50, values: { val_loss: 3, extra: 1 } }] }, { '--learning-rate': '0.003' });
		const charts = runChartsOf([slow, fast], measures);
		expect(charts.map((c) => c.name)).toEqual(['loss', 'val_loss', 'lr', 'extra']);
		const val = charts.find((c) => c.name === 'val_loss')!;
		expect(val.title).toBe('Error on the held-back text');
		expect(val.series.map((s) => [s.label, s.color, s.points])).toEqual([
			['Learning rate 0.001', 1, [{ x: 0, value: 4.1 }, { x: 100, value: 2.2 }]],
			['Learning rate 0.003', 2, [{ x: 50, value: 3 }]]
		]);
		expect(charts.find((c) => c.name === 'loss')!.series.map((s) => s.color)).toEqual([1]);
		expect(charts.find((c) => c.name === 'extra')!.series.map((s) => s.color)).toEqual([2]);
		expect(charts.filter((c) => c.aside).map((c) => c.name)).toEqual(['lr', 'extra']);
		expect(stepsOf([slow, fast])).toEqual({ from: 0, to: 100 });
		expect(stepsOf([])).toEqual({ from: 0, to: 0 });
	});

	it('lists the templates of the runs, newest first, and cycles its colours', () => {
		expect(templatesOf([run('a', { template: 'planted-bugs' }), run('b'), run('c', { template: null }), run('d')])).toEqual(['planted-bugs', 'couch']);
		expect([colorOf(0), colorOf(5), colorOf(6)]).toEqual([1, 6, 1]);
	});

	it('shows the template of the newest run until one is chosen, and the one chosen while it has runs', () => {
		const runs = [run('a', { ended_at: '2026-12-07T09:00:00Z' }), run('b', { template: 'planted-bugs', ended_at: '2026-12-07T11:00:00Z' }), run('c', { template: null, ended_at: '2026-12-07T12:00:00Z' })];
		expect(templateIn(runs, null)).toBe('planted-bugs');
		expect(templateIn(runs, 'couch')).toBe('couch');
		expect(templateIn(runs, 'fine-tune')).toBe('planted-bugs');
		expect(templateIn([], null)).toBe('');
		expect(templateIn([run('d')], null)).toBe('couch');
	});

	it("picks the two newest of a template until a person picks there, keeps each template's picks apart, and lets go of a pick no longer listed", () => {
		const couch = [run('x'), run('y'), run('z')];
		const bugs = [run('b-1', { template: 'planted-bugs' }), run('b-2', { template: 'planted-bugs' })];
		let picks: Record<string, string[]> = {};
		expect(picksIn(couch, picks['couch'])).toEqual(['x', 'y']);
		picks = { ...picks, couch: togglePick(picksIn(couch, picks['couch']), 'z') };
		picks = { ...picks, 'planted-bugs': togglePick(picksIn(bugs, picks['planted-bugs']), 'b-1') };
		expect(picksIn(bugs, picks['planted-bugs'])).toEqual(['b-2']);
		expect(picksIn(couch, picks['couch'])).toEqual(['x', 'y', 'z']);
		expect(picksIn([], undefined)).toEqual([]);
		expect(picksIn(couch, ['z', 'gone'])).toEqual(['z']);
		expect(picksIn(couch, [])).toEqual([]);
	});
});

describe("a team's own image's runs (Windlet.Ui#272)", () => {
	const order = (id: string, image: string, outcome: string | null, args: string[] = []) => ({ order: id, image, outcome, args }) as unknown as Order;

	it('groups the runs that ended by their image, apart from the templates, newest first', () => {
		const groups = ownRunGroups(
			[
				order('a', 'registry.windlet.io/t/synion-finetune:resume-1@sha256:61b2', 'finished'),
				order('b', 'registry.windlet.io/t/synion-finetune@sha256:fdc8', 'finished'),
				order('c', 'registry.windlet.io/t/synion-finetune:resume-1', null),
				order('d', 'registry.windlet.io/playground/couch@sha256:0e66', 'finished'),
				order('e', 'busybox:1.36', 'stopped')
			],
			['registry.windlet.io/playground/couch@sha256:1111']
		);
		expect(groups.map((g) => [g.name, g.title, g.orders.map((o) => o.order)])).toEqual([
			['own:registry.windlet.io/t/synion-finetune', 'synion-finetune', ['a', 'b']],
			['own:busybox', 'busybox', ['e']]
		]);
		expect(repositoryOf('localhost:5187/t/x:1')).toBe('localhost:5187/t/x');
	});

	it('names each run by the args it was sent, under its image', () => {
		const group = { name: 'own:r/x', title: 'x', orders: [order('a', 'r/x:1', 'finished', ['--epochs', '1'])] };
		const run = { order: 'a', template: null, name: 'Order a', arguments: [], phase: 'ended', outcome: 'finished', queued_at: '', ended_at: null, points: [{ step: 0, values: {} }], best: null, cut: false };
		expect(asOwnRuns([run, { ...run, order: 'b' }], group).map((r) => [r.template, r.name])).toEqual([
			['own:r/x', '--epochs 1'],
			['own:r/x', 'Order a']
		]);
		expect(asOwnRuns([{ ...run, points: [] }], group), 'a run with no training line').toEqual([]);
	});
});
