import { describe, expect, it } from 'vitest';
import type { EarlierRun, Order, OrderTemplate } from './apiTypes';
import { continuing, outputKeyOf, pickedRun, resumeArgsOf, resumeNamesOf, resumes, RUNS_LISTED, runsFor, runsOf, startFromHint } from './resume';

const A = '3f2a0c1e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const B = '6c1f4e2a-8b3d-4c5e-9f70-1a2b3c4d5e6f';

const couch: OrderTemplate = {
	name: 'couch',
	title: 'Train a small GPT',
	description: 'Trains.',
	image: `registry.windlet.io/playground/gpt@sha256:${'a'.repeat(64)}`,
	args: ['--input-data-path', '/input/shakespeare.txt', '--max-steps', '5000'],
	deadline_seconds: 7200,
	contract: '1.0',
	resume: ['--resume', '{dir}'],
	resume_file: 'last.pt'
};

function order(over: Partial<Order>): Order {
	return {
		job: null,
		order: A,
		cloud: 'c',
		size: null,
		phase: 'ended',
		attempt: 1,
		queued_at: '2026-11-25T14:00:00Z',
		started_at: '2026-11-25T14:01:00Z',
		ended_at: '2026-11-25T14:10:00Z',
		outcome: 'finished',
		reason: null,
		deadline_seconds: 7200,
		receipt: null,
		output_state: 'stored',
		...over
	};
}

describe('resume', () => {
	it('offers a resume only for a template of a contract this page speaks that says how and by which file', () => {
		expect(resumes(couch)).toBe(true);
		expect(resumes({ ...couch, contract: '2.0' }), 'a contract this page does not speak').toBe(false);
		expect(resumes({ ...couch, contract: null })).toBe(false);
		expect(resumes({ ...couch, resume: null })).toBe(false);
		expect(resumes({ ...couch, resume: [] }), '{dir} once').toBe(false);
		expect(resumes({ ...couch, resume: ['--a', '{dir}', '--b', '{dir}'] })).toBe(false);
		expect(resumes({ ...couch, resume: ['--from={dir}/x'] }), 'the folder may sit inside an argument').toBe(true);
		expect(resumes({ ...couch, resume_file: null })).toBe(false);
		expect(resumes({ ...couch, resume_file: 'runs/last.pt' }), 'files_named finds a file by its name alone').toBe(false);
		expect(resumes({ ...couch, resume_file: 'a,b' })).toBe(false);
	});

	it('asks get-storage for the files of the templates that resume, each once', () => {
		expect(resumeNamesOf([couch, { ...couch, name: 'other' }, { ...couch, name: 'fresh', resume: null, resume_file: null }])).toEqual({ names: ['last.pt'], cut: false });
		expect(resumeNamesOf([{ ...couch, resume: null }])).toEqual({ names: [], cut: false });
	});

	it("lists the ended runs whose stored output holds a file asked, by that file's name wherever it sits in the output", () => {
		const orders = [order({ order: A }), order({ order: B, outcome: 'failed' })];
		const outputs = [
			{ order: A, files: [{ path: '20261125-1401/last.pt', bytes: 9 }, { path: 'checkpoint.pt', bytes: 3 }], files_truncated: false },
			{ order: B, files: [{ path: 'last.pt', bytes: 9 }], files_truncated: false }
		];
		expect(runsOf(orders, outputs, ['last.pt'])).toEqual({
			runs: [
				{ order: A, ended_at: '2026-11-25T14:10:00Z', outcome: 'finished', files: ['last.pt'] },
				{ order: B, ended_at: '2026-11-25T14:10:00Z', outcome: 'failed', files: ['last.pt'] }
			],
			whole: true,
			unlisted: false
		});
	});

	it('leaves out a run with no such file, one still running, one with no stored output and an id that is no order', () => {
		const outputs = [{ order: A, files: [{ path: 'checkpoint.pt', bytes: 3 }], files_truncated: false }];
		expect(runsOf([order({ order: A })], outputs, ['last.pt']).runs, 'a run of 0.1.0 left no last.pt').toEqual([]);
		expect(runsOf([order({ phase: 'running', outcome: null })], [{ order: A, files: [{ path: 'last.pt', bytes: 1 }], files_truncated: false }], ['last.pt']).runs).toEqual([]);
		expect(runsOf([order({ output_state: 'forgotten' })], [], ['last.pt'])).toEqual({ runs: [], whole: true, unlisted: false });
		expect(runsOf([order({ order: 'o-1' })], [{ order: 'o-1', files: [{ path: 'last.pt', bytes: 1 }], files_truncated: false }], ['last.pt']).runs).toEqual([]);
	});

	it('says the list may be short when an output is not listed or its files were cut', () => {
		expect(runsOf([order({})], [], ['last.pt'])).toMatchObject({ whole: false, unlisted: true });
		expect(runsOf([order({})], [{ order: A, files: null }], ['last.pt'])).toMatchObject({ whole: false, unlisted: true });
		expect(runsOf([order({})], [{ order: A, files: [{ path: 'last.pt', bytes: 1 }], files_truncated: true }], ['last.pt'])).toEqual({ runs: [{ order: A, ended_at: '2026-11-25T14:10:00Z', outcome: 'finished', files: ['last.pt'] }], whole: false, unlisted: true });
	});

	it(`lists ${RUNS_LISTED} runs at most, in the order get-orders gives them, and says when there were more`, () => {
		const listed = (n: number) => {
			const ids = Array.from({ length: n }, (_, i) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`);
			return { ids, found: runsOf(ids.map((id) => order({ order: id })), ids.map((id) => ({ order: id, files: [{ path: 'last.pt', bytes: 1 }], files_truncated: false })), ['last.pt']) };
		};
		const more = listed(RUNS_LISTED + 3);
		expect(more.found.runs.map((r) => r.order)).toEqual(more.ids.slice(0, RUNS_LISTED));
		expect(more.found).toMatchObject({ whole: false, unlisted: false });
		expect(listed(RUNS_LISTED).found.whole).toBe(true);
	});

	it("offers a template only the runs that hold its own file, and none when it cannot resume", () => {
		const runs: EarlierRun[] = [
			{ order: A, ended_at: null, outcome: 'finished', files: ['last.pt'] },
			{ order: B, ended_at: null, outcome: 'finished', files: ['state.bin'] }
		];
		expect(runsFor(couch, runs).map((r) => r.order)).toEqual([A]);
		expect(runsFor({ ...couch, contract: '2.0' }, runs)).toEqual([]);
	});

	it("fills {dir} with the folder the run's output unpacks to, and reads that output as an input", () => {
		expect(resumeArgsOf(couch, A)).toEqual(['--resume', `/input/orders/${A}`]);
		expect(resumeArgsOf({ resume: ['--from={dir}/last.pt'] }, A)).toEqual([`--from=/input/orders/${A}/last.pt`]);
		expect(outputKeyOf(A)).toBe(`orders/${A}/`);
	});

	it("continues a run only while it is offered: resume's args after the template's own, and its output beside the keys read", () => {
		const runs = [{ order: A }];
		expect(pickedRun(runs, A)).toBe(A);
		expect(pickedRun(runs, B), 'a run no longer offered is a new run').toBe('');
		expect(pickedRun(runs, '')).toBe('');
		expect(continuing(couch, A, ['--max-steps', '10000'], ['shakespeare.txt'])).toEqual({ args: ['--max-steps', '10000', '--resume', `/input/orders/${A}`], keys: ['shakespeare.txt', `orders/${A}/`] });
		expect(continuing(couch, '', ['--max-steps', '5000'], ['shakespeare.txt']), 'a new run sends what it did before').toEqual({ args: ['--max-steps', '5000'], keys: ['shakespeare.txt'] });
	});

	it('tells a failed read, a run whose files are not all listed and a list cut at the newest apart, and says nothing when every run is listed', () => {
		expect(startFromHint('last.pt', 0, 'unread')).toContain('could not be read just now');
		expect(startFromHint('last.pt', 2, 'unread')).toContain('Some of your earlier runs could not be read');
		const unlisted = startFromHint('last.pt', 0, 'unlisted');
		expect(unlisted).toContain('not all listed');
		expect(unlisted).toContain('files_named=last.pt');
		expect(unlisted).not.toContain('newest');
		const cut = startFromHint('last.pt', 0, 'newest');
		expect(cut).toContain('No run listed here has left a last.pt');
		expect(cut).toContain('not all your runs were read');
		expect(cut).toContain('files_named=last.pt');
		expect(cut).not.toContain('next reading');
		expect(startFromHint('last.pt', 2, 'newest')).toContain('Only your newest runs are listed');
		expect(startFromHint('last.pt', 0, null)).toBe('No run of yours has left a last.pt to continue yet.');
		expect(startFromHint('last.pt', 2, null)).toBeNull();
	});
});
