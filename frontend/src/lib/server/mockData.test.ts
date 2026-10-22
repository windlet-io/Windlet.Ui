import { describe, expect, it } from 'vitest';
import { onlineSeconds, rentedSeconds, sumByCurrency } from '#lib/numbers.js';
import { mockHostOverview, mockOrders, mockSpend } from './mockData';

const NOW = Date.UTC(2026, 9, 22, 12);

describe('the mock fixtures', () => {
	it('bill no more host time than the machine was online', () => {
		const { machines, usage } = mockHostOverview(NOW);
		const online = onlineSeconds(machines[0]!.transitions, usage.from, new Date(NOW).toISOString());
		expect(rentedSeconds(usage.jobs)).toBeLessThanOrEqual(online);
	});

	it('run every billed job inside a stretch the machine was up', () => {
		const { machines, usage } = mockHostOverview(NOW);
		const t = machines[0]!.transitions;
		const stretches = t.flatMap((x, i) => (x.type === 'PeerJoined' && t[i + 1]?.type === 'PeerLost' ? [[Date.parse(x.at), Date.parse(t[i + 1]!.at)]] : []));
		for (const j of usage.jobs) {
			const a = Date.parse(j.started);
			const b = Date.parse(j.ended!);
			expect(stretches.some(([from, to]) => a >= from! && b <= to!)).toBe(true);
		}
	});

	it('total what the jobs say, in GBP', () => {
		const { usage } = mockHostOverview(NOW);
		expect(usage.totals).toEqual(sumByCurrency(usage.jobs));
		expect(usage.totals.map((t) => t.currency)).toEqual(['GBP']);
		expect(mockSpend(NOW).cap?.currency).toBe('GBP');
	});

	it('never show a client the machine its order ran on', () => {
		for (const o of mockOrders(NOW).orders) expect(o).not.toHaveProperty('peer');
		for (const j of mockSpend(NOW).jobs) expect(j.peer).toBeNull();
	});
});
