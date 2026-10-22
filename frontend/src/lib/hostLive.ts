import type { Machine, MachineStateChangedMessage, PeerTransition } from './apiTypes';

export function applyMachineState(machines: Machine[], change: MachineStateChangedMessage['machine']): Machine[] {
	return machines.map((m) => {
		if (m.peer !== change.peer || m.cloud !== change.cloud) return m;
		const transitions: PeerTransition[] = [...m.transitions];
		if (change.state === 'up' && m.state !== 'up') transitions.push({ type: 'PeerJoined', at: change.at });
		if (change.state !== 'up' && m.state === 'up') transitions.push({ type: 'PeerLost', at: change.at });
		return {
			...m,
			state: change.state,
			approve_code: change.state === 'joining' ? (change.approve_code ?? m.approve_code) : undefined,
			devices: change.devices ?? m.devices,
			observed_at: change.at,
			transitions
		};
	});
}

export function approveLine(code: string): string {
	return `best-peer approve ${code}`;
}
