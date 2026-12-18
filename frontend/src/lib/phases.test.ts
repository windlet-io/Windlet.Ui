import { describe, expect, it } from 'vitest';
import type { BestFact, Order, Workload, WorkloadPhase } from './apiTypes';
import { beforeStart, earlierAttempts, endedNewestFirst, exitNotice, fetchingNotice, foldWorkloads, inputsFetchingOf, jobStartingOf, phaseOf, pullNotice, pullProgressOf, readiedThisAttempt, readyingNotice, UNPLACED_WHEN_WAIT_ENDS, waitsForNotice } from './phases';

const t = (s: number) => new Date(Date.UTC(2026, 9, 20, 10, 0, s)).toISOString();
const f = (s: number, type: string, data: Record<string, unknown>, correlationid = 'c-1'): BestFact => ({ type, time: t(s), correlationid, data });
const receipt = { size: 'large', price_per_second: 0.0002, currency: 'GBP' };

const run: BestFact[] = [
	f(0, 'JobQueued', { order: 'o-1', cloud: 'windlet', size: 'large', image: 'img', deadline_seconds: 3600, holder: 'c-aa', attempt: 1, receipt }),
	f(2, 'JobPlaced', { job: 'o-1', cloud: 'windlet', peer: 'host-a1', device: 'gpu-0', receipt }),
	f(3, 'ImagePulling', { image: 'img', cloud: 'windlet', peer: 'host-a1', progress_pct: 10 }),
	f(5, 'JobStarted', { job: 'j-1', order: 'o-1', cloud: 'windlet', peer: 'host-a1', holder: 'c-aa', receipt }),
	f(9, 'JobFinished', { job: 'j-1', cloud: 'windlet', exit_code: 0 })
];

describe('phaseOf', () => {
	it('maps the job facts onto the four phases', () => {
		expect(phaseOf('JobQueued')).toBe('queued');
		expect(phaseOf('JobPlaced')).toBe('pulling');
		expect(phaseOf('ImagePulling')).toBe('pulling');
		expect(phaseOf('JobStarted')).toBe('running');
		expect(phaseOf('JobFinished')).toBe('ended');
		expect(phaseOf('JobFailed')).toBe('ended');
		expect(phaseOf('JobStopped')).toBe('ended');
		expect(phaseOf('DeploymentReady')).toBeNull();
	});
});

describe('foldWorkloads', () => {
	it('walks an order from queued to ended, step by step', () => {
		const phases = run.map((_, i) => foldWorkloads(run.slice(0, i + 1))[0]?.phase);
		expect(phases).toEqual(['queued', 'pulling', 'pulling', 'running', 'ended']);
	});

	it('keeps what each fact told: receipt, node, job id, times and outcome', () => {
		const [w] = foldWorkloads(run);
		expect(w).toMatchObject({
			order: 'o-1',
			job: 'j-1',
			node: 'host-a1',
			device: 'gpu-0',
			holder: 'c-aa',
			size: 'large',
			receipt,
			queued_at: t(0),
			started_at: t(5),
			ended_at: t(9),
			outcome: 'finished'
		});
	});

	it('folds facts delivered one at a time onto the rows it already has', () => {
		let rows = foldWorkloads([run[0]!]);
		for (const fact of [run[1]!, run[3]!, run[4]!]) rows = foldWorkloads([fact], rows);
		expect(rows[0]?.phase).toBe('ended');
		expect(rows[0]?.outcome).toBe('finished');
	});

	it('never moves a phase backwards', () => {
		const late = [...run.slice(0, 4), f(6, 'ImagePulling', { image: 'img', progress_pct: 90 })];
		expect(foldWorkloads(late)[0]?.phase).toBe('running');
	});

	it('ends the work of a lost node by the JobFailed the platform tells, not by any fact of its own', () => {
		const lost = [...run.slice(0, 4), f(20, 'PeerLost', { cloud: 'windlet', peer: 'host-a1', reason: 'unreachable', last_heard: t(15) })];
		expect(foldWorkloads(lost)[0]).toMatchObject({ phase: 'running', outcome: null, ended_at: null });
		const failed = [...run.slice(0, 4), f(20, 'JobFailed', { job: 'j-1', order: 'o-1', peer: 'host-a1', reason: 'the node that ran it was lost' })];
		expect(foldWorkloads(failed)[0]).toMatchObject({ phase: 'ended', outcome: 'failed', ended_at: t(20), reason: 'the node that ran it was lost' });
	});

	it('queues an order again on its second attempt', () => {
		const again = [
			...run.slice(0, 4),
			f(20, 'JobFailed', { job: 'j-1', order: 'o-1', peer: 'host-a1', reason: 'the node that ran it was lost' }),
			f(21, 'JobQueued', { order: 'o-1', cloud: 'windlet', size: 'large', attempt: 2 })
		];
		expect(foldWorkloads(again)[0]).toMatchObject({ phase: 'queued', attempt: 2, outcome: null, ended_at: null, job: null, started_at: null, node: null, device: null, receipt: null });
		const restarted = [...again, f(25, 'JobStarted', { job: 'j-1b', order: 'o-1', cloud: 'windlet', peer: 'host-b2', receipt })];
		expect(foldWorkloads(restarted)[0]).toMatchObject({ phase: 'running', job: 'j-1b', node: 'host-b2', started_at: t(25) });
	});

	it('leaves a row read on a later attempt where the reading put it, whatever an earlier attempt told', () => {
		const told = [
			...run.slice(0, 4),
			f(20, 'JobFailed', { job: 'j-1', order: 'o-1', peer: 'host-a1', reason: 'the node that ran it was lost' }),
			f(21, 'JobQueued', { order: 'o-1', cloud: 'windlet', size: 'large', attempt: 2 })
		];
		const read: Workload = {
			job: 'j-1b',
			order: 'o-1',
			cloud: 'windlet',
			size: 'large',
			phase: 'running',
			attempt: 2,
			queued_at: t(21),
			started_at: t(25),
			ended_at: null,
			outcome: null,
			reason: null,
			deadline_seconds: 3600,
			receipt,
			node: 'host-b2',
			device: 'gpu-1',
			holder: 'c-aa'
		};
		expect(foldWorkloads(told, [read])).toEqual([read]);
		const ended = [...told, f(40, 'JobFinished', { job: 'j-1b', order: 'o-1', exit_code: 0 })];
		expect(foldWorkloads(ended, [read])[0]).toMatchObject({ phase: 'ended', outcome: 'finished', ended_at: t(40), attempt: 2, node: 'host-b2' });
		const onlyTheEnd = [f(20, 'JobFailed', { job: 'j-1', order: 'o-1', peer: 'host-a1', reason: 'the node that ran it was lost' })];
		expect(foldWorkloads(onlyTheEnd, [read])).toEqual([read]);
		expect(foldWorkloads([...onlyTheEnd, f(40, 'JobFinished', { job: 'j-1b', order: 'o-1', exit_code: 0 })], [read])[0]).toMatchObject({ phase: 'ended', outcome: 'finished', ended_at: t(40) });
		const queuedAgain: Workload = { ...read, job: null, phase: 'queued', started_at: null, node: null, device: null };
		const replayed = [...onlyTheEnd, f(21, 'JobQueued', { order: 'o-1', cloud: 'windlet', size: 'large', attempt: 2 })];
		expect(foldWorkloads(replayed, [queuedAgain])).toEqual([queuedAgain]);
		expect(foldWorkloads([...replayed, f(25, 'JobPlaced', { job: 'o-1', cloud: 'windlet', peer: 'host-b2', device: 'gpu-1', receipt })], [queuedAgain])[0]).toMatchObject({ phase: 'pulling', node: 'host-b2', outcome: null });
	});

	it('names the outcome of a failure and a stop', () => {
		const failed = [...run.slice(0, 4), f(7, 'JobFailed', { job: 'j-1', reason: 'out of memory', fix: 'order a larger size' })];
		expect(foldWorkloads(failed)[0]).toMatchObject({ outcome: 'failed', reason: 'out of memory' });
		const stopped = [run[0]!, f(1, 'JobStopped', { job: 'o-1', reason: 'before it started' })];
		expect(foldWorkloads(stopped)[0]).toMatchObject({ phase: 'ended', outcome: 'stopped' });
	});

	it('keys a queued order by the order id the platform tells, and takes its receipt and deadline', () => {
		expect(foldWorkloads([run[0]!])[0]).toMatchObject({ order: 'o-1', phase: 'queued', receipt, deadline_seconds: 3600, queued_at: t(0) });
		expect(foldWorkloads([f(0, 'JobQueued', { job: 'o-1', size: 'large' })])).toEqual([]);
	});

	it('folds an order by a filter: what it asked, then the offer and model its placement sets, and no size', () => {
		const accepted = [
			{ offer: 'rtx-3090', model: 'RTX 3090', price_per_second: 0.00009 },
			{ offer: 'rtx-5090', model: 'RTX 5090', price_per_second: 0.00019 }
		];
		const queued = { asked: 'cuda-24gb', accepted, price_per_second: 0.00019, currency: 'GBP' };
		const placed = { ...queued, offer: 'rtx-3090', model: 'RTX 3090', price_per_second: 0.00009 };
		const facts = [
			f(0, 'JobQueued', { order: 'o-3', asked: 'cuda-24gb', attempt: 1, receipt: queued }, 'c-3'),
			f(2, 'JobPlaced', { order: 'o-3', asked: 'cuda-24gb', peer: 'host-a1', device: 'gpu-0', receipt: placed }, 'c-3'),
			f(5, 'JobStarted', { job: 'j-3', order: 'o-3', asked: 'cuda-24gb', receipt: placed }, 'c-3')
		];
		expect(foldWorkloads(facts.slice(0, 1))[0]).toMatchObject({ asked: 'cuda-24gb', size: null, receipt: { asked: 'cuda-24gb', offer: null, model: null, price_per_second: 0.00019 } });
		expect(foldWorkloads(facts)[0]).toMatchObject({ phase: 'running', asked: 'cuda-24gb', size: null, receipt: { offer: 'rtx-3090', model: 'RTX 3090', price_per_second: 0.00009 } });
	});

	it("holds an order it learns of from the stream as the account's own unless a fact names another holder", () => {
		const own = f(0, 'JobQueued', { order: 'o-2', size: 'small' }, 'c-2');
		expect(foldWorkloads([own])[0]?.holder).toBe('self');
		expect(foldWorkloads([run[0]!])[0]?.holder).toBe('c-aa');
	});

	it('ignores facts about orders it never saw queued', () => {
		expect(foldWorkloads([f(1, 'JobStarted', { job: 'j-9', order: 'o-9' }, 'c-9')])).toEqual([]);
	});
});

describe('endedNewestFirst', () => {
	it('keeps only the ended rows, the latest end first, and leaves the rows it was given as they were', () => {
		const row = (order: string, phase: WorkloadPhase, ended_at: string | null) => ({ order, phase, ended_at });
		const rows = [row('o-1', 'ended', t(5)), row('o-2', 'running', null), row('o-3', 'ended', t(9)), row('o-4', 'queued', null), row('o-5', 'ended', t(7))];
		const before = rows.map((r) => r.order);
		expect(endedNewestFirst(rows).map((r) => r.order)).toEqual(['o-3', 'o-5', 'o-1']);
		expect(rows.map((r) => r.order)).toEqual(before);
		expect(endedNewestFirst([row('o-2', 'pulling', null)])).toEqual([]);
	});
});

describe('the attempts its nodes failed', () => {
	it('lists them oldest first and leaves out one without its reason', () => {
		const attempts = [
			{ attempt: 2, reason: 'the node that ran it was lost', ended_at: t(40) },
			{ attempt: 1, reason: 'the node that ran it was restarted', ended_at: t(20) },
			{ attempt: 3, reason: '', ended_at: t(60) }
		];
		expect(earlierAttempts({ attempts }).map((a) => a.attempt)).toEqual([1, 2]);
		expect(earlierAttempts({})).toEqual([]);
	});
});

describe('the image being pulled', () => {
	const pulling = { phase: 'pulling' as const, started_at: null, ended_at: null, attempt: 1 };
	const bytes = (n: number) => `${n} B`;
	const duration = (s: number) => `${s}s`;

	it('says the bytes, the rate and the time left, as the stream tells them', () => {
		const heard = pullProgressOf({ order: 'o-1', attempt: 1, bytes: 2100, total_bytes: 9000, total_final: true, phase: 'downloading', bytes_per_second: 2, seconds_left: 3450 }, 1000)!;
		const words = pullNotice(pulling, heard, 2000, bytes, duration);
		expect(words).toContain('pulling its image: 2100 B of 9000 B, 2 B/s, about 3450s left');
		expect(words).toContain('nothing is billed');
	});

	it('says no time left while no rate is known, and nothing once quiet, another attempt or started', () => {
		const unrated = pullProgressOf({ order: 'o-1', attempt: 1, bytes: 0, total_bytes: 9000, total_final: true, bytes_per_second: 0, seconds_left: null }, 1000)!;
		expect(pullNotice(pulling, unrated, 2000, bytes, duration)).toContain('0 B of 9000 B. ');
		expect(pullNotice(pulling, unrated, 1000 + 120_001, bytes, duration)).toBeNull();
		expect(pullNotice({ ...pulling, attempt: 2 }, unrated, 2000, bytes, duration)).toBeNull();
		const started: Pick<Order, 'phase' | 'started_at' | 'ended_at' | 'attempt'> = { phase: 'running', started_at: '2026-11-03T00:00:00Z', ended_at: null, attempt: 1 };
		expect(pullNotice(started, unrated, 2000, bytes, duration)).toBeNull();
		expect(pullNotice(pulling, unrated, 2000, bytes, duration, true)).toBeNull();
		const downloaded = pullProgressOf({ order: 'o-1', attempt: 1, bytes: 9000, total_bytes: 9000, total_final: true, phase: 'unpacking', progress_pct: 70, bytes_per_second: null, seconds_left: null }, 1000)!;
		expect(pullNotice(pulling, downloaded, 2000, bytes, duration)).toContain('downloaded its image, 9000 B, and is unpacking it, 70% done.');
		expect(pullProgressOf({ order: 'o-1', attempt: 1, bytes: 1 }, 1000)).toBeNull();
	});

	it('says no total while a layer has not said its size, and never reads the first layer as the whole image', () => {
		const first = pullProgressOf({ order: 'o-1', attempt: 1, bytes: 37, total_bytes: 37, total_final: false, phase: 'downloading', bytes_per_second: 9, seconds_left: null }, 1000)!;
		expect(pullNotice(pulling, first, 2000, bytes, duration)).toContain('pulling its image: 37 B so far, 9 B/s. ');
	});
});

describe('what the node is readying before its job starts', () => {
	const pulling = { phase: 'pulling' as const, started_at: null, ended_at: null, attempt: 1 };
	const bytes = (n: number) => `${n} B`;
	const duration = (s: number) => `${s}s`;
	const pull = pullProgressOf({ order: 'o-1', attempt: 1, bytes: 10, total_bytes: 90, bytes_per_second: 2, seconds_left: 40 }, 1000)!;
	const fetching = inputsFetchingOf({ order: 'o-1', attempt: 1, objects: 2, objects_fetched: 1, bytes: 5, total_bytes: 9 }, 1000)!;

	it('counts an image pulled or inputs fetched only since the order was last placed, so a next attempt is told its own pull', () => {
		const first = [f(1, 'JobPlaced', {}, 'o-1'), f(2, 'ImagePulled', {}, 'o-1'), f(3, 'InputsFetched', {}, 'o-1'), f(4, 'ImagePulled', {}, 'o-2')];
		expect(readiedThisAttempt(first, 'o-1')).toEqual({ pulled: true, fetched: true });
		expect(readiedThisAttempt([...first, f(5, 'JobQueued', {}, 'o-1'), f(6, 'JobPlaced', {}, 'o-1')], 'o-1')).toEqual({ pulled: false, fetched: false });
		expect(readiedThisAttempt([f(1, 'ImagePulled', {}, 'o-1')], 'o-1')).toEqual({ pulled: true, fetched: false });
	});

	it('says the step its node is at once its image is there, until its job starts, and nothing of an earlier attempt', () => {
		const starting = jobStartingOf({ order: 'o-1', attempt: 1, step: 'container', seconds: 40 }, 1000)!;
		const both = { pulled: true, fetched: true };
		expect(readyingNotice(pulling, fetching, pull, 2000, bytes, duration, both, starting)).toContain('has its image and is setting up its container and card. ');
		expect(readyingNotice(pulling, undefined, pull, 2000, bytes, duration, { pulled: false, fetched: false }, starting), 'a pull goes first').toContain('pulling its image');
		expect(readyingNotice({ ...pulling, attempt: 2 }, undefined, undefined, 2000, bytes, duration, both, starting)).toBeNull();
		expect(readyingNotice({ ...pulling, started_at: 'x' }, undefined, undefined, 2000, bytes, duration, both, starting)).toBeNull();
		expect(readyingNotice(pulling, undefined, undefined, 1000 + 120_001, bytes, duration, both, starting)).toBeNull();
		expect(jobStartingOf({ order: 'o-1', attempt: 1 }, 1000)).toBeNull();
	});

	it('says the inputs being fetched before the image, the image while no fetch is told, and neither once both are done', () => {
		expect(readyingNotice(pulling, fetching, pull, 2000, bytes, duration, { pulled: true, fetched: false })).toContain('fetching its inputs');
		expect(readyingNotice(pulling, undefined, pull, 2000, bytes, duration, { pulled: false, fetched: false })).toContain('pulling its image');
		expect(readyingNotice(pulling, undefined, pull, 2000, bytes, duration, { pulled: true, fetched: false })).toBeNull();
		expect(readyingNotice(pulling, fetching, pull, 2000, bytes, duration, { pulled: true, fetched: true })).toBeNull();
	});
});

describe('the inputs being fetched', () => {
	const heard = inputsFetchingOf({ order: 'o-1', attempt: 1, objects: 7, objects_fetched: 2, bytes: 1024, total_bytes: 4096 }, 1000)!;
	const pulling = { phase: 'pulling' as const, started_at: null, ended_at: null, attempt: 1 };
	const bytes = (n: number) => `${n} B`;

	it('says how far the fetch has come, and that nothing runs yet', () => {
		const words = fetchingNotice(pulling, heard, 2000, bytes);
		expect(words).toContain('fetching its inputs: 2 of 7 objects done, 1024 B of 4096 B');
		expect(words).toContain('Nothing runs yet');
		expect(words).toContain('nothing is billed');
	});

	it("says what is read so far when an input's size is not known, one in the team's own store", () => {
		const unsized = inputsFetchingOf({ order: 'o-1', attempt: 1, objects: 2, objects_fetched: 1, bytes: 1024, total_bytes: null }, 1000)!;
		expect(fetchingNotice(pulling, unsized, 2000, bytes)).toContain('1 of 2 objects done, 1024 B so far');
		expect(inputsFetchingOf({ order: 'o-1', attempt: 1, objects: 2, objects_fetched: 1, bytes: 1024 }, 1000)).toBeNull();
	});

	it('says nothing once the stream has been quiet, or the order moved on', () => {
		expect(fetchingNotice(pulling, heard, 1000 + 120_001, bytes)).toBeNull();
		expect(fetchingNotice({ ...pulling, attempt: 2 }, heard, 2000, bytes), 'what the node before it fetched').toBeNull();
		expect(fetchingNotice(pulling, heard, 2000, bytes, true), 'its node told InputsFetched').toBeNull();
		expect(fetchingNotice(pulling, undefined, 2000, bytes)).toBeNull();
		expect(fetchingNotice({ ...pulling, phase: 'queued' }, heard, 2000, bytes)).toBeNull();
		expect(fetchingNotice({ ...pulling, started_at: 'x' }, heard, 2000, bytes)).toBeNull();
		expect(fetchingNotice({ ...pulling, ended_at: 'x' }, heard, 2000, bytes)).toBeNull();
	});

	it('takes only what the stream tells whole', () => {
		expect(inputsFetchingOf({ order: 'o-1', objects: 7 }, 1)).toBeNull();
		expect(inputsFetchingOf(null, 1)).toBeNull();
	});
});

describe('what its job exited with', () => {
	it('says a non-zero exit is the job\'s own failure, and nothing of a zero or none', () => {
		expect(exitNotice({ exit_code: 3 })).toBe('Its job exited 3, its own failure: its logs say why.');
		expect(exitNotice({ exit_code: -1 })).toContain('exited -1');
		expect(exitNotice({ exit_code: 0 })).toBeNull();
		expect(exitNotice({ exit_code: null })).toBeNull();
		expect(exitNotice({})).toBeNull();
	});
});

describe('beforeStart', () => {
	const at = '2026-11-02T10:00:00Z';

	it('says what a queued order waits for, and that logs, readings and billing begin at the start', () => {
		const words = beforeStart({ phase: 'queued', started_at: null, ended_at: null });
		expect(words?.notice).toContain('Waiting for a node');
		expect(words?.notice).toContain('Logs and readings begin once its job starts');
		expect(words?.notice).toContain('nothing is billed');
	});

	it('says an order queued again waits for a node it has not tried, ends in time at no charge, and how to try again', () => {
		const words = beforeStart({ phase: 'queued', started_at: null, ended_at: null, attempt: 2 });
		expect(words?.notice).toContain('a node that has not tried it');
		expect(words?.notice).toContain('in time it ends at no charge');
		expect(words?.notice).toContain("stop it (Stop, or your agent's stop-job)");
	});

	it('says nothing of a node failing it on a first attempt, told or not', () => {
		for (const attempt of [undefined, 1]) {
			const words = beforeStart({ phase: 'queued', started_at: null, ended_at: null, attempt });
			expect(words?.notice).toContain('Waiting for a node');
			expect(words?.notice).not.toContain('failed it');
		}
	});

	it('says an order placed again is getting ready, and says nothing more of an order that ended on a later attempt', () => {
		expect(beforeStart({ phase: 'pulling', started_at: null, ended_at: null, attempt: 2 })?.notice).toContain('getting the image and the inputs ready');
		expect(beforeStart({ phase: 'ended', started_at: null, ended_at: at, attempt: 2 })?.notice).toBeNull();
	});

	it('says a pulling order is getting ready and may take long, so an empty page is expected', () => {
		const words = beforeStart({ phase: 'pulling', started_at: null, ended_at: null });
		expect(words?.notice).toContain('getting the image and the inputs ready');
		expect(words?.notice).toContain('many minutes');
		expect(words?.logs).toContain('once it starts');
		expect(words?.readings).toContain('once it starts');
	});

	it('promises nothing of an order that ended before it started', () => {
		const words = beforeStart({ phase: 'ended', started_at: null, ended_at: at });
		expect(words?.notice).toBeNull();
		expect(words?.logs).toContain('ended before its job started');
		expect(words?.readings).toContain('ended before its job started');
	});

	it('has nothing to say once the job has started', () => {
		expect(beforeStart({ phase: 'running', started_at: at, ended_at: null })).toBeNull();
		expect(beforeStart({ phase: 'ended', started_at: at, ended_at: at })).toBeNull();
	});
});

describe('waitsForNotice', () => {
	const queued = (waits_for: string[] | null | undefined) => ({ phase: 'queued' as const, started_at: null, ended_at: null, waits_for });

	it('says a queued order waits for a node that gives a port, and that it ends unplaced at no charge once its wait is over (Windlet.Ui#153, #278)', () => {
		expect(waitsForNotice(queued(['port']))).toBe(`Not placed yet: no node that serves it gives a port. ${UNPLACED_WHEN_WAIT_ENDS}`);
		expect(UNPLACED_WHEN_WAIT_ENDS).toContain('wait is over');
		expect(UNPLACED_WHEN_WAIT_ENDS).toContain('unplaced at no charge');
	});

	it("says each of get-menu's reasons in plain words, the menu's own for short_of's", () => {
		expect(waitsForNotice(queued(['not_offered']))).toContain('nothing on the market serves it');
		expect(waitsForNotice(queued(['network']))).toContain('gives the network it asked for');
		expect(waitsForNotice(queued(['land']))).toContain('lands files in your storage');
		expect(waitsForNotice(queued(['image']))).toContain('can pull its image');
		expect(waitsForNotice(queued(['disk']))).toContain('no room now: a node is short of disk');
		expect(waitsForNotice(queued(['booked']))).toContain('Not placed yet: all booked.');
		expect(waitsForNotice(queued(['booked', 'disk']))).toContain('no room now: some booked, a node is short of disk');
		for (const reason of ['owner', 'draining', 'contract', 'down']) expect(waitsForNotice(queued([reason]))).toContain('no room now: ');
	});

	it("says an order on the account's own machine that waits for disk is short of free disk there, how much it asks and what to do (Windlet.Ui#202)", () => {
		const own = { ...queued(['disk']), asked: 'own', receipt: { asked: 'own', accepted: [], offer: null, model: null, price_per_second: 0, currency: 'EUR', disk_bytes: 53687091200 } };
		const said = waitsForNotice(own)!;
		expect(said).toContain('the machine has less free disk than this order asks (50 GiB)');
		expect(said).toContain('free some on it');
		expect(said).not.toContain('a node is short of disk');
		expect(said).toContain(UNPLACED_WHEN_WAIT_ENDS);
		expect(waitsForNotice({ ...own, receipt: null })).toContain('the machine has less free disk than this order asks:');
		expect(waitsForNotice({ ...own, waits_for: ['booked', 'disk'] })).toContain('Not placed yet: all booked; the machine has less free disk');
		expect(waitsForNotice({ ...own, asked: 'gpu-a' })).toContain('no room now: a node is short of disk');
		expect(waitsForNotice({ ...own, asked: undefined })).toContain('the machine has less free disk than this order asks (50 GiB)');
	});

	it('names a reason it has no words for as the API told it, rather than hide it', () => {
		expect(waitsForNotice(queued(['ports_closed']))).toContain('Not placed yet: ports_closed.');
	});

	it('says a card can take it now when it waits for nothing, with no word of the deadline', () => {
		expect(waitsForNotice(queued([]))).toBe('A card can take it now: it is placed within moments.');
	});

	it('says nothing once it is placed, started or ended, or when the API did not tell it', () => {
		expect(waitsForNotice({ ...queued(['port']), phase: 'pulling' })).toBeNull();
		expect(waitsForNotice({ ...queued(['port']), started_at: '2026-11-08T10:00:00Z' })).toBeNull();
		expect(waitsForNotice({ ...queued(['port']), ended_at: '2026-11-08T10:00:00Z' })).toBeNull();
		expect(waitsForNotice(queued(null))).toBeNull();
		expect(waitsForNotice(queued(undefined))).toBeNull();
	});
});
