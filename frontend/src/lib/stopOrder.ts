import type { Order } from './apiTypes.js';

export interface StopAsk {
	title: string;
	says: string;
	confirmLabel: string;
}

export function stoppable(o: Pick<Order, 'phase' | 'ended_at'>): boolean {
	return o.ended_at === null && o.phase !== 'ended';
}

export function stopAsk(o: Pick<Order, 'phase'>): StopAsk {
	return {
		title: 'Stop this order?',
		says:
			o.phase === 'queued'
				? 'No node has taken it yet, so it ends at once, as stopped by you.'
				: 'Its node is told to stop it, and it ends as stopped by you once the node has.',
		confirmLabel: 'Stop it'
	};
}
