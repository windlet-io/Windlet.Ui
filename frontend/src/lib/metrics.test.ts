import { describe, expect, it } from 'vitest';
import type { JobLogLine } from './apiTypes';
import { bestOf, betterOf, drawnOf, emptyMetrics, METRIC_LINE_MAX, METRIC_NAMES_MAX, metricChartsOf, metricLineOf, METRICS_PREFIX, keepLines, takeMetrics } from './metrics';

const AT = '2026-11-09T10:00:00Z';
const out = (seq: number, text: string): JobLogLine => ({ seq, stream: 'out', at: AT, text });
const err = (seq: number, text: string): JobLogLine => ({ seq, stream: 'err', at: AT, text });
const line = (data: unknown) => `${METRICS_PREFIX}${JSON.stringify(data)}\n`;

describe('a metrics line', () => {
	it('is the prefix, then one JSON object with a step and named numbers', () => {
		expect(metricLineOf(`${METRICS_PREFIX}{"step": 100, "loss": 2.31, "val_loss": 2.4}`)).toEqual({ step: 100, values: { loss: 2.31, val_loss: 2.4 } });
	});

	it('starts with exactly windlet-training/1 and a space, as the API tells a job to print it', () => {
		expect(METRICS_PREFIX).toBe('windlet-training/1 ');
		expect(metricLineOf('windlet-training/1 {"step":1,"loss":1}')).toEqual({ step: 1, values: { loss: 1 } });
		expect(metricLineOf('windlet-metrics/1 {"step":1,"loss":1}')).toBeNull();
	});

	it('takes a line ended by a carriage return as well', () => {
		expect(metricLineOf(`${METRICS_PREFIX}{"step":1,"loss":1}\r`)).toEqual({ step: 1, values: { loss: 1 } });
	});

	it('is nothing without the exact prefix at the start of the line', () => {
		expect(metricLineOf('step 100: loss 2.31')).toBeNull();
		expect(metricLineOf(` ${METRICS_PREFIX}{"step":1,"loss":1}`)).toBeNull();
		expect(metricLineOf(`${METRICS_PREFIX.trim()}{"step":1,"loss":1}`)).toBeNull();
		expect(metricLineOf(`windlet-training/2 {"step":1,"loss":1}`)).toBeNull();
	});

	it('is nothing without a whole step of zero or more', () => {
		for (const step of [-1, 1.5, '1', null]) expect(metricLineOf(`${METRICS_PREFIX}${JSON.stringify({ step, loss: 1 })}`)).toBeNull();
		expect(metricLineOf(`${METRICS_PREFIX}{"loss":1}`)).toBeNull();
	});

	it('is nothing when it is not one JSON object', () => {
		expect(metricLineOf(`${METRICS_PREFIX}{"step":1,`)).toBeNull();
		expect(metricLineOf(`${METRICS_PREFIX}[1,2]`)).toBeNull();
	});

	it('keeps only finite numbers under names of lowercase letters, digits and underscores', () => {
		expect(metricLineOf(`${METRICS_PREFIX}{"step":3,"loss":1,"lr":3e-4,"note":"warm","Bad":1,"nested":{"a":1},"big":1e400,"x-y":2}`)).toEqual({ step: 3, values: { loss: 1, lr: 0.0003 } });
	});

	it('is nothing when it names no number at all', () => {
		expect(metricLineOf(`${METRICS_PREFIX}{"step":3,"note":"warm"}`)).toBeNull();
	});

	it('is nothing past the longest line read', () => {
		expect(metricLineOf(`${METRICS_PREFIX}{"step":1,"loss":1,"pad":"${'x'.repeat(METRIC_LINE_MAX)}"}`)).toBeNull();
	});
});

describe('the metrics of a run', () => {
	it('joins the pieces the logs hold into whole lines before reading them', () => {
		const read = takeMetrics(emptyMetrics(), [out(0, `${METRICS_PREFIX}{"step":1,`), out(1, '"loss":2.5}\nstep 1 done\n'), out(2, line({ step: 2, loss: 2.1 }))]);
		expect(read.points).toEqual([
			{ step: 1, values: { loss: 2.5 } },
			{ step: 2, values: { loss: 2.1 } }
		]);
		expect(read.next).toBe(2);
	});

	it('reads standard output alone, so a piece of standard error never breaks a line in two', () => {
		const read = takeMetrics(emptyMetrics(), [out(0, `${METRICS_PREFIX}{"step":1,`), err(1, `${METRICS_PREFIX}{"step":9,"loss":9}\n`), out(2, '"loss":2.5}\n')]);
		expect(read.points).toEqual([{ step: 1, values: { loss: 2.5 } }]);
	});

	it('waits for the end of a line before reading it', () => {
		const read = takeMetrics(emptyMetrics(), [out(0, `${METRICS_PREFIX}{"step":1,"loss":2.5}`)]);
		expect(read.points).toEqual([]);
		expect(takeMetrics(read, [out(1, '\n')]).points).toEqual([{ step: 1, values: { loss: 2.5 } }]);
	});

	it('takes each piece once, whatever is handed to it again', () => {
		const once = takeMetrics(emptyMetrics(), [out(0, line({ step: 1, loss: 2 }))]);
		expect(takeMetrics(once, [out(0, line({ step: 1, loss: 2 }))])).toBe(once);
	});

	it('drops the line it was in the middle of when pieces are missing, rather than join two lines that never met', () => {
		const read = takeMetrics(emptyMetrics(), [out(0, `${METRICS_PREFIX}{"step":1,`), out(5, '"loss":2.5}\n'), out(6, line({ step: 2, loss: 2 }))]);
		expect(read.points).toEqual([{ step: 2, values: { loss: 2 } }]);
	});

	it('drops a line that grows past the longest read, and reads the next', () => {
		const read = takeMetrics(emptyMetrics(), [out(0, `${METRICS_PREFIX}{"step":1,"pad":"`), out(1, 'x'.repeat(METRIC_LINE_MAX)), out(2, '"}\n'), out(3, line({ step: 2, loss: 2 }))]);
		expect(read.points).toEqual([{ step: 2, values: { loss: 2 } }]);
		expect(read.partial).toBe('');
	});

	it('keeps its steps in order, a step told again taking the later values, as a run resumed from a checkpoint tells them', () => {
		const read = takeMetrics(emptyMetrics(), [out(0, line({ step: 1, loss: 3 })), out(1, line({ step: 3, loss: 2 })), out(2, line({ step: 2, loss: 2.5, val_loss: 2.6 })), out(3, line({ step: 3, val_loss: 2.2 }))]);
		expect(read.points).toEqual([
			{ step: 1, values: { loss: 3 } },
			{ step: 2, values: { loss: 2.5, val_loss: 2.6 } },
			{ step: 3, values: { loss: 2, val_loss: 2.2 } }
		]);
	});

	it(`charts the first ${METRIC_NAMES_MAX} names it reads and no more`, () => {
		const many = Object.fromEntries(Array.from({ length: METRIC_NAMES_MAX + 2 }, (_, i) => [`m${i}`, i]));
		const read = takeMetrics(emptyMetrics(), [out(0, line({ step: 1, ...many })), out(1, line({ step: 2, m0: 1, m13: 5 }))]);
		expect(read.names).toHaveLength(METRIC_NAMES_MAX);
		expect(read.names).not.toContain('m13');
		expect(read.points[1]).toEqual({ step: 2, values: { m0: 1 } });
	});
});

describe('the charts of a run', () => {
	const read = takeMetrics(emptyMetrics(), [
		out(0, line({ step: 0, loss: 4.2, val_loss: 4.3, lr: 0.001 })),
		out(1, line({ step: 100, loss: 2.1, val_loss: 2.2, lr: 0.001 })),
		out(2, line({ step: 200, loss: 1.6, val_loss: 1.9 })),
		out(3, line({ step: 300, loss: 1.2, val_loss: 2.0, val_accuracy: 0.5 }))
	]);

	it('draws a validation series on the chart of what it validates, and any other name on its own', () => {
		const charts = metricChartsOf(read);
		expect(charts.map((c) => [c.name, c.series.map((s) => s.name)])).toEqual([
			['loss', ['loss', 'val_loss']],
			['lr', ['lr']],
			['val_accuracy', ['val_accuracy']]
		]);
		expect(charts[0]!.series[1]!.points).toEqual([
			{ x: 0, value: 4.3 },
			{ x: 100, value: 2.2 },
			{ x: 200, value: 1.9 },
			{ x: 300, value: 2.0 }
		]);
		expect(charts[1]!.series[0]!.points.map((p) => p.x)).toEqual([0, 100]);
	});

	it("names a chart and its series as the order's template says its measures, each with its sentence, and sets aside what is no score (Windlet.Ui#241)", () => {
		const measures = [
			{ name: 'loss', title: 'Training error', description: 'On what it trains on.', better: 'lower' as const },
			{ name: 'val_loss', title: 'Held-back error', description: 'On what it never trains on.', better: 'lower' as const },
			{ name: 'lr', title: 'Learning rate', description: 'A setting.', better: null }
		];
		const charts = metricChartsOf(read, measures);
		expect(charts.map((c) => [c.title, c.series.map((s) => s.label), c.notes.map((n) => n.name), c.aside, betterOf(c)])).toEqual([
			['loss', ['Training error', 'Held-back error'], ['loss', 'val_loss'], false, 'lower is better'],
			['Learning rate', ['Learning rate'], ['lr'], true, null],
			['val_accuracy', ['val_accuracy'], [], true, null]
		]);
		expect(metricChartsOf(read).map((c) => [c.title, c.aside, c.notes])).toEqual([
			['loss', false, []],
			['lr', false, []],
			['val_accuracy', false, []]
		]);
	});

	it('calls two series of one chart by their raw names when their measures share a title, so each stays told apart', () => {
		const same = [
			{ name: 'loss', title: 'Error', description: 'On what it trains on.', better: 'lower' as const },
			{ name: 'val_loss', title: 'Error', description: 'On what it never trains on.', better: 'lower' as const }
		];
		const chart = metricChartsOf(read, same)[0]!;
		expect(chart.series.map((s) => s.label)).toEqual(['loss', 'val_loss']);
		expect(chart.notes.map((n) => n.title)).toEqual(['Error', 'Error']);
	});

	it('names the step of the lowest validation loss as the best, and how far the run went past it', () => {
		expect(bestOf(read)).toEqual({ step: 200, value: 1.9, past: 100, last: 2.0 });
	});

	it('names no best for a run that tells no validation loss', () => {
		expect(bestOf(takeMetrics(emptyMetrics(), [out(0, line({ step: 1, loss: 2 }))]))).toBeNull();
	});
});

describe('the training kept past the logs', () => {
	it('reads every training line of each piece, whatever else it holds, one point a step merged with what is held', () => {
		const held = takeMetrics(emptyMetrics(), [out(0, line({ step: 1, loss: 3 }))]);
		const read = keepLines(held, [out(4, `${line({ step: 1, val_loss: 3.5 })}${line({ step: 2, loss: 2 })}`), out(9, `epoch 1\n${line({ step: 3, loss: 1 })}`), out(12, '')]);
		expect(read.points).toEqual([
			{ step: 1, values: { loss: 3, val_loss: 3.5 } },
			{ step: 2, values: { loss: 2 } },
			{ step: 3, values: { loss: 1 } }
		]);
		expect(read.names).toEqual(['loss', 'val_loss']);
		expect(read.next).toBe(held.next);
	});

	it('leaves the read as it is when no piece holds a training line', () => {
		const held = takeMetrics(emptyMetrics(), [out(0, line({ step: 1, loss: 3 }))]);
		expect(keepLines(held, [out(3, ''), out(4, 'not one\n')])).toBe(held);
	});
});

describe('a chart drawn', () => {
	it('keeps a series its own colour, else the first and the second', () => {
		const points = [{ x: 0, value: 1 }];
		const chart = { name: 'loss', title: 'loss', notes: [], aside: false, series: [{ name: 'loss', label: 'a', points }, { name: 'val_loss', label: 'b', points }] };
		expect(drawnOf(chart).map((s) => s.color)).toEqual([1, 2]);
		expect(drawnOf({ ...chart, series: chart.series.map((s, i) => ({ ...s, color: i === 0 ? (5 as const) : (6 as const) })) }).map((s) => [s.label, s.color, s.points])).toEqual([
			['a', 5, points],
			['b', 6, points]
		]);
	});
});
