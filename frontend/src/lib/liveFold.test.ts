import { describe, expect, it } from 'vitest';
import type { CloudEventEnvelope, Node, Order, Workload } from './apiTypes';
import { applyEnvelope, EMPTY_LIVE, endsOf, factsSince, foldNodeWorkloads, foldOrders, isJobFact, landedOf, layNodeStates, movesOf, startsAndEnds, type LiveState } from './liveFold';

const t = (s: number) => new Date(Date.UTC(2026, 9, 22, 10, 0, s)).toISOString();
let n = 0;
const ev = (s: number, type: string, data: Record<string, unknown>, correlationid?: string): CloudEventEnvelope => ({
	id: `e-${++n}`,
	type,
	time: t(s),
	data,
	...(correlationid ? { correlationid } : {})
});
const receipt = { size: 'medium', price_per_second: 0.00011, currency: 'GBP' };

function play(events: CloudEventEnvelope[], from: LiveState = EMPTY_LIVE): LiveState {
	return events.reduce(applyEnvelope, from);
}

describe('a file a job landed', () => {
	it('is told once and moves no phase, whatever the order is doing', () => {
		const landed = ev(1, 'ResultLanded', { order: 'o-1', name: 'a.bin', bytes: 5, sha256: 'ab', key: 'landed/o-1/a.bin' }, 'o-1');
		const state = play([landed, landed]);
		expect(state.facts.map((f) => f.type)).toEqual(['ResultLanded']);
		expect(startsAndEnds(state.facts)).toBe(0);
		expect(isJobFact('ResultLanded')).toBe(false);
	});
});

describe('what an order has landed', () => {
	const order = { order: 'o-1', landed_count: 1, landed_bytes: 5 } as Order;
	const landed = (id: number, on: string, count: number, bytes: number) =>
		ev(id, 'ResultLanded', { order: on, name: `f-${count}`, landed_count: count, landed_bytes: bytes }, on);

	it('is what the stream told since the read, for this order alone', () => {
		const state = play([landed(1, 'o-1', 2, 9), landed(2, 'o-2', 7, 70), landed(3, 'o-1', 3, 12)]);
		expect(landedOf(order, state.facts)).toEqual({ count: 3, bytes: 12, own: false });
	});

	it('never goes back to a fact older than the read', () => {
		const state = play([landed(1, 'o-1', 1, 5)]);
		expect(landedOf({ ...order, landed_count: 4, landed_bytes: 40 }, state.facts)).toEqual({ count: 4, bytes: 40, own: false });
		expect(landedOf({ order: 'o-1' } as Order, [])).toEqual({ count: 0, bytes: 0, own: false });
	});

	it("says the files are in the team's own store, from the read or from the stream", () => {
		const store = { url: 'azure-blob:https://teamacct.blob.core.windows.net/runs', prefix: 'landed/o-1/' };
		expect(landedOf({ ...order, landed_store: store }, []).own).toBe(true);
		const told = play([ev(1, 'ResultLanded', { order: 'o-1', name: 'm.bin', store: store.url, landed_count: 2, landed_bytes: 9 }, 'o-1')]);
		expect(landedOf(order, told.facts)).toEqual({ count: 2, bytes: 9, own: true });
	});

	it('changes no row of a table', () => {
		const rows = [{ order: 'o-1', node: 'lab-a', device: null, holder: 'self' }] as unknown as Workload[];
		const facts = play([landed(1, 'o-1', 2, 9)]).facts;
		expect(foldNodeWorkloads(rows, facts, 'lab-a')).toEqual(rows);
		expect(foldOrders([{ order: 'o-1' } as Order], facts).map((o) => o.order)).toEqual(['o-1']);
	});
});

describe('a change to the account', () => {
	it('says only that the account moved, once, and holds no fact of it', () => {
		const minted = ev(1, 'AccountChanged', { event: 'ApiKeyGenerated' });
		const set = ev(2, 'AccountChanged', { event: 'TenantSettingSet' });
		const s = play([minted, set, minted]);
		expect(s.account).toBe(set.id);
		expect(s.facts).toEqual([]);
		expect(s.support).toBeNull();
		expect(play([ev(1, 'SupportReplyPosted', { message_id: 'm-1', author: 'support' })]).account).toBeNull();
	});
});

describe('a change to a node', () => {
	it('says only that a workspace moved', () => {
		const changed = ev(1, 'WorkspaceChanged', { workspace: 'w-1', event: 'MemberJoined' });
		const s = play([changed]);
		expect(s.workspaceChanged).toBe(changed.id);
		expect(s.nodeChanged).toBeNull();
		expect(s.account).toBeNull();
	});

	it('says only that a node moved, once, apart from its state and from the account', () => {
		const registered = ev(1, 'NodeChanged', { node: 'lab-a', event: 'NodeRegistered' });
		const revoked = ev(2, 'NodeChanged', { node: 'lab-a', event: 'NodeKeyRevoked' });
		const s = play([registered, revoked, registered]);
		expect(s.nodeChanged).toBe(revoked.id);
		expect(s.nodes).toEqual({});
		expect(s.account).toBeNull();
		expect(s.facts).toEqual([]);
		expect(play([ev(1, 'NodeStateChanged', { node: 'lab-a', state: 'up' })]).nodeChanged).toBeNull();
	});
});

describe('an order changed with no fact of its own', () => {
	it('keeps the last change told of each order, once, by its correlation, so one told beside another is not lost (Windlet.Ui#136)', () => {
		const resolved = ev(1, 'OrderChanged', { order: 'o-1', event: 'InputsResolved' }, 'o-1');
		const listed = ev(2, 'OrderChanged', { order: 'o-2', event: 'OutputListed' }, 'o-2');
		const again = ev(3, 'OrderChanged', { order: 'o-1', event: 'OutputListed' }, 'o-1');
		const s = play([resolved, listed, resolved]);
		expect(s.orderChanged).toEqual({ 'o-1': resolved.id, 'o-2': listed.id });
		expect(play([again], s).orderChanged).toEqual({ 'o-1': again.id, 'o-2': listed.id });
		expect(s.facts).toEqual([]);
		expect(s.account).toBeNull();
		expect(play([ev(1, 'OrderChanged', { event: 'InputsResolved' })]).orderChanged).toEqual({});
	});
});

describe("an agent's registration", () => {
	it("keeps the last status told of each agent by the label it gave itself, once, so another agent's does not hide it (Windlet.Ui#136)", () => {
		const approved = ev(1, 'RegistrationChanged', { status: 'approved', agent: 'laptop', event: 'RegistrationApproved' });
		const claimed = ev(2, 'RegistrationChanged', { status: 'claimed', agent: 'laptop', event: 'RegistrationClaimed' });
		const other = ev(3, 'RegistrationChanged', { status: 'approved', agent: 'desktop', event: 'RegistrationApproved' });
		const s = play([approved, claimed, other, approved]);
		expect(s.registrations).toEqual({ laptop: { id: claimed.id, status: 'claimed' }, desktop: { id: other.id, status: 'approved' } });
		expect(play([ev(1, 'RegistrationChanged', { status: 'claimed' })]).registrations).toEqual({});
		expect(play([ev(1, 'UnknownChanged', { event: 'Something' })])).toEqual(EMPTY_LIVE);
	});
});

describe('a word on the support thread', () => {
	it('says only that there is one to read, once', () => {
		const said = ev(1, 'SupportReplyPosted', { message_id: 'm-1', author: 'support' });
		const asked = ev(2, 'FeedbackSubmitted', { message_id: 'm-2', author: 'user' });
		const s = play([said, asked, said]);
		expect(s.support).toBe(asked.id);
		expect(s.facts).toEqual([]);
		expect(play([ev(1, 'SomethingElse', {})]).support).toBeNull();
	});
});

describe('a cash fact', () => {
	it('keeps the last balance told, once for each fact, and is no job fact', () => {
		const granted = ev(1, 'CashGranted', { grant_id: 'g', amount: 5_000_000, balance: 5_000_000, reason: 'welcome' });
		const bought = ev(2, 'CashBought', { payment_ref: 'p', amount: 1_000_000, currency: 'EUR', balance: 6_000_000 });
		const state = play([granted, bought, granted]);
		expect(state.cash).toEqual({ balance: 6_000_000, at: t(2) });
		expect(state.facts).toEqual([]);
		expect(state.seq).toBe(0);
	});
});

const order: Order = {
	job: null,
	order: 'o-1',
	cloud: 'windlet',
	size: 'medium',
	phase: 'queued',
	attempt: 1,
	queued_at: t(0),
	started_at: null,
	ended_at: null,
	outcome: null,
	reason: null,
	deadline_seconds: 3600,
	receipt: null
};

describe('applyEnvelope', () => {
	it('keeps the job facts for the fold, with their correlation and their place in arrival order', () => {
		const s = play([ev(0, 'JobQueued', { order: 'o-1' }, 'c-1'), ev(1, 'JobFailed', { job: 'o-1', reason: 'the node that ran it was lost' }, 'c-1')]);
		expect(s.facts).toEqual([
			{ type: 'JobQueued', time: t(0), correlationid: 'c-1', data: { order: 'o-1' }, seq: 1 },
			{ type: 'JobFailed', time: t(1), correlationid: 'c-1', data: { job: 'o-1', reason: 'the node that ran it was lost' }, seq: 2 }
		]);
		expect(s.seq).toBe(2);
	});

	it('numbers each new job fact on from the sequence it is given, and gives nothing to a fact it already has or a node state', () => {
		const queued = ev(0, 'JobQueued', { order: 'o-1' });
		const s = play([queued, queued, ev(1, 'NodeStateChanged', { node: 'node-a1', state: 'up' }), ev(2, 'JobPlaced', { job: 'o-1' })], { ...EMPTY_LIVE, seq: 40 });
		expect(s.facts.map((f) => f.seq)).toEqual([41, 42]);
		expect(s.seq).toBe(42);
	});

	it('sets a node state from NodeStateChanged, the latest winning', () => {
		const s = play([ev(1, 'NodeStateChanged', { node: 'node-a1', state: 'up' }), ev(9, 'NodeStateChanged', { node: 'node-a1', state: 'lost' })]);
		expect(s.nodes).toEqual({ 'node-a1': { name: 'node-a1', state: 'lost', at: t(9) } });
	});

	it('ignores other types, malformed node states and events it already has', () => {
		const queued = ev(0, 'JobQueued', { order: 'o-1' });
		const s = play([queued, ev(1, 'DeploymentReady', {}), ev(2, 'NodeStateChanged', { node: 'node-a1', state: 'joining' }), queued]);
		expect(s.facts).toHaveLength(1);
		expect(s.nodes).toEqual({});
		expect(applyEnvelope(s, queued)).toBe(s);
	});

	it('knows the job facts', () => {
		expect(isJobFact('JobStarted')).toBe(true);
		expect(isJobFact('PeerLost')).toBe(false);
		expect(isJobFact('JobStopping')).toBe(false);
		expect(isJobFact('NodeStateChanged')).toBe(false);
	});
});

describe('folding the stream onto what the query returned', () => {
	const stream = [
		ev(0, 'JobQueued', { order: 'o-1', size: 'medium' }, 'c-1'),
		ev(1, 'JobPlaced', { job: 'o-1', peer: 'node-a1', device: 'gpu-0', receipt }, 'c-1'),
		ev(2, 'JobStarted', { job: 'j-1', order: 'o-1', peer: 'node-a1', receipt }, 'c-1'),
		ev(3, 'JobQueued', { order: 'o-2', size: 'large', holder: '52d04e1b' }, 'c-2'),
		ev(4, 'JobPlaced', { job: 'o-2', peer: 'node-a1', device: 'gpu-0', receipt }, 'c-2')
	];

	it("moves the account own order to the machine and card its placement names, and holds no one else's", () => {
		const [o, ...rest] = foldOrders([order], play(stream).facts);
		expect(rest).toEqual([]);
		expect(o).toMatchObject({ order: 'o-1', job: 'j-1', phase: 'running', started_at: t(2), receipt, node: 'node-a1', device: 'gpu-0' });
		expect(o).not.toHaveProperty('holder');
	});

	it('keeps the machine and card the read placed an order on through a fact that does not move it (Windlet.Ui#233)', () => {
		const placed = { ...order, phase: 'running' as const, node: 'node-b', device: 'gpu-1' };
		const [o] = foldOrders([placed], play([ev(9, 'RunMetered', { order: placed.order, seconds: 3, billed_seconds: 3, cost: 0, currency: 'EUR', cause: 'job' }, 'c-1')]).facts);
		expect(o).toMatchObject({ node: 'node-b', device: 'gpu-1' });
	});

	it("keeps what became of an order's output through the fold, and adds none where the read said none", () => {
		const fact = (o: string) => ev(9, 'RunMetered', { order: o, seconds: 3, billed_seconds: 3, cost: 0, currency: 'EUR', cause: 'job' }, 'c-1');
		const rows: Order[] = [
			{ ...order, order: 'o-s', phase: 'ended', output_state: 'stored' },
			{ ...order, order: 'o-n', phase: 'ended', output_state: 'none' },
			{ ...order, order: 'o-a', phase: 'ended' }
		];
		const folded = foldOrders(rows, play([fact('o-s'), fact('o-n'), fact('o-a')]).facts);
		expect(folded.find((o) => o.order === 'o-s')!.output_state).toBe('stored');
		expect(folded.find((o) => o.order === 'o-n')!.output_state).toBe('none');
		expect(folded.find((o) => o.order === 'o-a')).not.toHaveProperty('output_state');
	});

	it('takes an order off its card when it is queued again for another attempt', () => {
		const placed = { ...order, phase: 'running' as const, node: 'node-b', device: 'gpu-1' };
		const [o] = foldOrders([placed], play([ev(9, 'JobQueued', { order: placed.order, attempt: 2, reason: 'the node that ran it was lost' }, 'c-1')]).facts);
		expect(o).toMatchObject({ phase: 'queued', node: null, device: null });
	});

	it('takes what an end was billed from RunMetered, and says in words that a job its node ended was not billed', () => {
		const lost = [
			...stream.slice(0, 3),
			ev(5, 'JobFailed', { job: 'j-1', order: 'o-1', reason: 'the node that ran it was lost' }, 'c-1'),
			ev(6, 'RunMetered', { order: 'o-1', seconds: 3, billed_seconds: 0, cost: 0, currency: 'EUR', cause: 'node' }, 'c-1')
		];
		const [o] = foldOrders([order], play(lost).facts);
		expect(o).toMatchObject({ phase: 'ended', billed: { seconds: 0, cost: 0, cause: 'node' } });
		expect(o?.reason).toBe('the node that ran it was lost; the node was at fault, not the order, so nothing was billed');

		const finished = [...stream.slice(0, 3), ev(5, 'JobFinished', { job: 'j-1', order: 'o-1', exit_code: 0 }, 'c-1'), ev(6, 'RunMetered', { order: 'o-1', seconds: 3, billed_seconds: 3, cost: 0.0012, currency: 'EUR', cause: 'job' }, 'c-1')];
		const [f] = foldOrders([order], play(finished).facts);
		expect(f).toMatchObject({ billed: { seconds: 3, cost: 0.0012, cause: 'job' }, reason: null });
	});

	it('returns the rows untouched with no facts', () => {
		const rows = [order];
		expect(foldOrders(rows, [])).toBe(rows);
	});

	it('shows a node the workloads placed on it, with their holder', () => {
		const rows = foldNodeWorkloads([], play(stream).facts, 'node-a1');
		expect(rows.map((w) => [w.order, w.holder, w.phase])).toEqual([
			['o-2', '52d04e1b', 'pulling'],
			['o-1', 'self', 'running']
		]);
		expect(foldNodeWorkloads([], play(stream).facts, 'node-b2')).toEqual([]);
	});

	it('keeps a queried workload and moves it on', () => {
		const queried: Workload = { ...order, order: 'o-3', job: 'j-3', phase: 'running', started_at: t(0), node: 'node-a1', device: 'gpu-0', holder: '17f3a9c0' };
		const [w] = foldNodeWorkloads([queried], play([ev(5, 'JobFinished', { job: 'j-3' })]).facts, 'node-a1');
		expect(w).toMatchObject({ order: 'o-3', phase: 'ended', outcome: 'finished', ended_at: t(5) });
	});

	it('lays live node states over the queried nodes', () => {
		const node: Node = { name: 'node-a1', state: 'registered', status: 'open', driver: null, registered_at: t(0), observed_at: t(0), devices: [] };
		const s = play([ev(3, 'NodeStateChanged', { node: 'node-a1', state: 'up' })]);
		expect(layNodeStates([node], s.nodes)).toEqual([{ ...node, state: 'up', observed_at: t(3) }]);
	});

	it('keeps the facts received after a given place in arrival order', () => {
		const s = play([ev(0, 'JobQueued', { order: 'o-1' }), ev(1, 'JobPlaced', { job: 'o-1' }), ev(2, 'JobStarted', { job: 'o-1' })]);
		expect(factsSince(s.facts, 0).map((f) => f.type)).toEqual(['JobQueued', 'JobPlaced', 'JobStarted']);
		expect(factsSince(s.facts, 2).map((f) => f.type)).toEqual(['JobStarted']);
		expect(factsSince(s.facts, 3)).toEqual([]);
	});

	it("folds onto a reading only the facts received after it landed, so an earlier attempt's end does not end a later attempt the reading shows queued", () => {
		const before = play([ev(10, 'JobFailed', { job: 'o-1', order: 'o-1', reason: 'the node that ran it was lost' }, 'o-1')]);
		const reread: Order = { ...order, attempt: 2, queued_at: t(11) };
		const readAt = before.seq;
		expect(foldOrders([reread], factsSince(before.facts, readAt))).toEqual([reread]);
		const after = play([ev(12, 'JobPlaced', { job: 'o-1', peer: 'node-a1', device: 'gpu-0', receipt }, 'o-1')], before);
		expect(foldOrders([reread], factsSince(after.facts, readAt))[0]).toMatchObject({ phase: 'pulling', attempt: 2, outcome: null, ended_at: null, receipt });
		expect(foldOrders([reread], after.facts)[0]).toMatchObject({ phase: 'ended', outcome: 'failed' });
	});

	it("counts one order's moves, its pull's progress and every other order's facts left out", () => {
		const f = (type: string, correlationid?: string) => ({ type, time: t(1), data: {}, correlationid });
		const facts = [
			f('JobQueued', 'o-1'),
			f('JobPlaced', 'o-1'),
			f('ImagePulling', 'o-1'),
			f('ImagePulling', 'o-1'),
			f('ImagePulled', 'o-1'),
			f('InputsFetched', 'o-1'),
			f('JobStarted', 'o-1'),
			f('JobListening', 'o-1'),
			f('JobStarted', 'o-2'),
			f('PeerLost'),
			f('JobStopping', 'o-1'),
			f('JobStopped', 'o-1'),
			f('RunMetered', 'o-1'),
			f('OutputsStored', 'o-1'),
			f('OutputFailed', 'o-1'),
			f('OutputForgotten', 'o-1'),
			f('OutputExpired', 'o-1')
		];
		expect(movesOf(facts, 'o-1')).toBe(13);
		expect(movesOf(facts, 'o-2')).toBe(1);
		expect(movesOf(facts, null)).toBe(0);
	});

	it('keeps from the stream every fact that moves an order, so a loaded model is read again when it first answers', () => {
		const heard = play([ev(1, 'JobStarted', { order: 'o-1', job: 'j-1' }, 'o-1'), ev(2, 'JobListening', { order: 'o-1', port: 8080 }, 'o-1'), ev(3, 'JobStopping', { order: 'o-1' }, 'o-1'), ev(4, 'OutputFailed', { order: 'o-1' }, 'o-1'), ev(5, 'OutputForgotten', { order: 'o-1' }, 'o-1'), ev(6, 'PeerLost', { peer: 'node-a1' }), ev(7, 'OutputExpired', { order: 'o-1', reason: 'it expired' }, 'o-1')]);
		expect(heard.facts.map((f) => f.type)).toEqual(['JobStarted', 'JobListening', 'JobStopping', 'OutputFailed', 'OutputForgotten', 'OutputExpired']);
		expect(movesOf(heard.facts, 'o-1')).toBe(6);
	});

	it("counts the facts that end an order's run, that order's alone (Windlet.Ui#161)", () => {
		const f = (type: string, correlationid: string) => ({ type, time: t(1), data: {}, correlationid });
		expect(endsOf([f('JobStarted', 'o-1'), f('JobFinished', 'o-1'), f('JobFailed', 'o-1'), f('JobStopped', 'o-1'), f('RunMetered', 'o-1'), f('JobFinished', 'o-2')], 'o-1')).toBe(3);
	});

	it('counts the facts that start or end a workload', () => {
		expect(startsAndEnds(play([...stream, ev(6, 'JobFinished', { job: 'j-1' })]).facts)).toBe(2);
		expect(startsAndEnds([{ type: 'PeerLost', time: t(7), data: { peer: 'node-a1' } }])).toBe(0);
		expect(startsAndEnds(play([...stream, ev(7, 'RunMetered', { order: 'o-1', seconds: 5, billed_seconds: 5, cost: 0.002, currency: 'EUR', cause: 'job' }, 'c-1')]).facts)).toBe(2);
	});
});
