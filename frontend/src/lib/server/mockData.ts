import type {
	AccountView,
	ClientOffers,
	ClientOrders,
	HostHistory,
	HostOverview,
	HostUsage,
	HostUsageJob,
	Machine,
	MachineDetail,
	Order,
	PeerTransition,
	Usage,
	UsageJob,
	Workload
} from '#lib/apiTypes.js';
import {
	MOCK_APPROVE_CODE,
	MOCK_CLOUD,
	MOCK_CURRENCY,
	MOCK_DRIVER,
	MOCK_FEE_RATE,
	MOCK_PEER,
	MOCK_SIZES,
	MOCK_TENANT_ID,
	mockHostCpu,
	mockRtx5090,
	mockSizePrice
} from '#lib/mockFixtures.js';
import { sumByCurrency } from '#lib/numbers.js';

export { isMockMode } from './utils';

export const MOCK_USER = { userId: MOCK_TENANT_ID, userEmail: '' };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WINDOW_DAYS = 7;

const iso = (t: number) => new Date(t).toISOString();
const round = (x: number, p: number) => Math.round(x * 10 ** p) / 10 ** p;

function today(now: number): number {
	return Math.floor(now / DAY) * DAY;
}

function windowFrom(now: number): number {
	return today(now) - WINDOW_DAYS * DAY;
}

interface Run {
	job: string;
	order: string;
	holder: string;
	size: string;
	from: number;
	to: number;
	outcome: 'finished' | 'failed' | 'stopped' | 'lost';
	priceCut?: { at: number; price: number };
}

function runsOnHost(now: number): Run[] {
	const start = windowFrom(now);
	const plan: [number, number, number, string, string][] = [
		[0, 9, 4.5, 'large', 'c-4e1b'],
		[0, 15, 3, 'medium', 'c-9a20'],
		[1, 8, 11, 'large', 'c-4e1b'],
		[2, 10, 2, 'small', 'c-17f3'],
		[2, 14, 6, 'large', 'c-9a20'],
		[3, 9, 12.5, 'large', 'c-4e1b'],
		[4, 12, 5, 'medium', 'c-52d0'],
		[4, 18, 5.25, 'large', 'c-17f3'],
		[5, 8, 9, 'large', 'c-9a20'],
		[5, 19, 2, 'small', 'c-52d0'],
		[6, 9, 7.25, 'large', 'c-4e1b'],
		[6, 17, 4, 'medium', 'c-17f3']
	];
	return plan.map(([day, hour, hours, size, holder], i) => {
		const from = start + day * DAY + hour * HOUR;
		const n = String(i + 1).padStart(4, '0');
		const run: Run = {
			job: `j-${n}`,
			order: `o-${n}`,
			holder,
			size,
			from,
			to: from + hours * HOUR,
			outcome: i === 3 ? 'failed' : i === 9 ? 'stopped' : i === 7 ? 'lost' : 'finished'
		};
		if (i === 5) run.priceCut = { at: from + 6 * HOUR, price: 0.00021 };
		return run;
	});
}

function usageJobOf(run: Run, peer: string | null): UsageJob {
	const price = mockSizePrice(run.size);
	const cuts = run.priceCut
		? [
				{ from: run.from, to: run.priceCut.at, price },
				{ from: run.priceCut.at, to: run.to, price: run.priceCut.price }
			]
		: [{ from: run.from, to: run.to, price }];
	const intervals = cuts.map((c) => {
		const seconds = (c.to - c.from) / 1000;
		return { from: iso(c.from), to: iso(c.to), seconds, price_per_second: c.price, factor: 1, cost: round(seconds * c.price, 6) };
	});
	const seconds = intervals.reduce((s, i) => s + i.seconds, 0);
	return {
		job: run.job,
		order: run.order,
		cloud: MOCK_CLOUD,
		peer,
		size: run.size,
		currency: MOCK_CURRENCY,
		started: iso(run.from),
		ended: iso(run.to),
		running: false,
		end_inferred: run.outcome === 'lost',
		seconds,
		factor: 1,
		cost: round(
			intervals.reduce((s, i) => s + i.cost, 0),
			6
		),
		intervals
	};
}

function workloadOf(run: Run): Workload {
	const price = mockSizePrice(run.size);
	return {
		job: run.job,
		order: run.order,
		cloud: MOCK_CLOUD,
		size: run.size,
		phase: 'ended',
		attempt: 1,
		queued_at: iso(run.from - 40_000),
		started_at: iso(run.from),
		ended_at: iso(run.to),
		outcome: run.outcome,
		reason:
			run.outcome === 'failed'
				? 'the container exited with code 137: out of host memory'
				: run.outcome === 'stopped'
					? 'stopped by its client'
					: run.outcome === 'lost'
						? 'the machine stopped answering'
						: null,
		deadline_seconds: null,
		receipt: { size: run.size, price_per_second: price, currency: MOCK_CURRENCY },
		peer: MOCK_PEER,
		device: 'gpu-0',
		holder: run.holder
	};
}

function transitions(now: number): PeerTransition[] {
	const start = windowFrom(now);
	const out: PeerTransition[] = [];
	for (let d = 0; d < WINDOW_DAYS; d++) {
		out.push({ type: 'PeerJoined', at: iso(start + d * DAY + 7 * HOUR) });
		out.push({ type: 'PeerLost', at: iso(start + d * DAY + 23 * HOUR + 30 * 60_000) });
	}
	return out;
}

export function mockMachine(now = Date.now()): Machine {
	return {
		cloud: MOCK_CLOUD,
		peer: MOCK_PEER,
		state: 'joining',
		driver: MOCK_DRIVER,
		observed_at: iso(now),
		approve_code: MOCK_APPROVE_CODE,
		devices: [mockRtx5090(), mockHostCpu()],
		transitions: transitions(now)
	};
}

export function mockHostUsage(now = Date.now()): HostUsage {
	const runs = runsOnHost(now);
	const jobs: HostUsageJob[] = runs.map((r) => ({ ...usageJobOf(r, MOCK_PEER), holder: r.holder }));
	return {
		from: iso(windowFrom(now)),
		to: iso(now),
		jobs,
		totals: sumByCurrency(jobs),
		fee_rate: MOCK_FEE_RATE
	};
}

export function mockHostOverview(now = Date.now()): HostOverview {
	return { machines: [mockMachine(now)], workloads: [], usage: mockHostUsage(now) };
}

export function mockMachineDetail(peer: string, now = Date.now()): MachineDetail | null {
	if (peer !== MOCK_PEER) return null;
	return { machine: mockMachine(now), workloads: [], usage: mockHostUsage(now) };
}

export function mockHostHistory(now = Date.now()): HostHistory {
	return { workloads: runsOnHost(now).map(workloadOf).reverse() };
}

export function mockOffers(): ClientOffers {
	return {
		menus: [
			{
				cloud: MOCK_CLOUD,
				currency: MOCK_CURRENCY,
				sizes: MOCK_SIZES.map((s) => ({ ...s, offered: s.name !== 'xlarge', available_now: s.name === 'small' || s.name === 'medium' }))
			}
		]
	};
}

function clientRuns(now: number): Run[] {
	const start = windowFrom(now);
	return [
		{ job: 'j-0901', order: 'o-0901', holder: 'self', size: 'medium', from: start + 2 * DAY + 20 * HOUR, to: start + 2 * DAY + 22.5 * HOUR, outcome: 'finished' },
		{ job: 'j-0902', order: 'o-0902', holder: 'self', size: 'small', from: start + 5 * DAY + 13 * HOUR, to: start + 5 * DAY + 13.75 * HOUR, outcome: 'finished' },
		{ job: 'j-0903', order: 'o-0903', holder: 'self', size: 'large', from: start + 6 * DAY + 21 * HOUR, to: start + 6 * DAY + 22 * HOUR, outcome: 'stopped' }
	];
}

export function mockOrders(now = Date.now()): ClientOrders {
	const orders: Order[] = clientRuns(now)
		.map((r) => {
			const { peer: _peer, device: _device, holder: _holder, ...order } = workloadOf(r);
			return { ...order, deadline_seconds: 4 * 3600, reason: r.outcome === 'stopped' ? 'stopped by your agent' : null };
		})
		.reverse();
	return { orders };
}

export function mockSpend(now = Date.now()): Usage {
	const jobs = clientRuns(now).map((r) => usageJobOf(r, null));
	const spent = round(
		jobs.reduce((s, j) => s + j.cost, 0),
		6
	);
	return {
		from: iso(windowFrom(now)),
		to: iso(now),
		jobs,
		totals: sumByCurrency(jobs),
		cap: { amount: 50, currency: MOCK_CURRENCY, spent, held: 0 }
	};
}

export function mockAccount(tenantId: string, now = Date.now()): AccountView {
	return {
		tenantId,
		created_at: iso(windowFrom(now) - 20 * DAY),
		keys: [
			{ label: 'host-agent', created_at: iso(windowFrom(now) - 20 * DAY + 3 * HOUR), last_used_at: iso(now - 2 * HOUR) },
			{ label: 'client-agent', created_at: iso(windowFrom(now) - 6 * DAY), last_used_at: iso(now - 26 * HOUR) }
		]
	};
}
