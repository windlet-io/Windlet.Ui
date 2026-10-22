import { describe, expect, it } from 'vitest';
import type { Machine } from './apiTypes';
import { applyMachineState, approveLine } from './hostLive';

const machine: Machine = {
	cloud: 'windlet',
	peer: 'host-a1',
	state: 'joining',
	driver: null,
	observed_at: '2026-10-20T10:00:00.000Z',
	approve_code: 'FAKE-C0DE',
	devices: [],
	transitions: []
};

describe('applyMachineState', () => {
	it('flips a pending machine to up, records the join and drops the code', () => {
		const [up] = applyMachineState([machine], { cloud: 'windlet', peer: 'host-a1', state: 'up', at: '2026-10-20T10:01:00.000Z' });
		expect(up).toMatchObject({ state: 'up', approve_code: undefined, transitions: [{ type: 'PeerJoined', at: '2026-10-20T10:01:00.000Z' }] });
		const [lost] = applyMachineState([up!], { cloud: 'windlet', peer: 'host-a1', state: 'unreachable', at: '2026-10-20T11:00:00.000Z' });
		expect(lost?.transitions.at(-1)).toEqual({ type: 'PeerLost', at: '2026-10-20T11:00:00.000Z' });
	});

	it('leaves other machines alone', () => {
		expect(applyMachineState([machine], { cloud: 'windlet', peer: 'other', state: 'up', at: 'x' })).toEqual([machine]);
	});

	it('writes the exact approve line', () => {
		expect(approveLine('FAKE-C0DE')).toBe('best-peer approve FAKE-C0DE');
	});
});
