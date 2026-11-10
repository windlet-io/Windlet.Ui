import type { Usage, UsageMember } from './apiTypes.js';

export type Period = 'day' | 'week' | 'month';

export const PERIODS: { id: Period; label: string; seconds: number }[] = [
	{ id: 'day', label: '24 hours', seconds: 86_400 },
	{ id: 'week', label: '7 days', seconds: 7 * 86_400 },
	{ id: 'month', label: '30 days', seconds: 30 * 86_400 }
];

export function periodOf(id: string | null | undefined): Period {
	return PERIODS.some((p) => p.id === id) ? (id as Period) : 'week';
}

export function fromFor(period: Period, now: number): string {
	const seconds = PERIODS.find((p) => p.id === period)!.seconds;
	return new Date(now - seconds * 1000).toISOString();
}

export function periodRead(usage: Usage | null): Period | null {
	const window = usage?.window_seconds;
	if (window === null || window === undefined) return null;
	return PERIODS.reduce((best, p) => (Math.abs(p.seconds - window) < Math.abs(best.seconds - window) ? p : best)).id;
}

export interface CardRow {
	key: string;
	node: string;
	model: string;
	seconds: number;
	busy: number | null;
}

export function cardRows(usage: Usage | null): CardRow[] | null {
	if (!usage?.nodes) return null;
	return usage.nodes.flatMap((n) =>
		n.gpus.map((g, i) => ({
			key: `${n.node}/${g.device ?? i}`,
			node: n.node,
			model: g.model ?? 'A card it no longer reports',
			seconds: g.seconds,
			busy: g.busy_share
		}))
	);
}

export interface MemberRow {
	key: string;
	who: string;
	how: string;
	seconds: number;
	jobs: number;
}

function agentOf(m: UsageMember): string {
	if (!m.key) return 'Their agent';
	return m.key_label ? `Their agent, key ${m.key_label}` : 'Their agent, a key with no label';
}

export function memberRows(usage: Usage | null): MemberRow[] {
	return (usage?.members ?? []).map((m, i) => ({
		key: `${m.member_id ?? ''}/${m.kind ?? ''}/${m.key ?? ''}/${i}`,
		who: m.email ?? (m.member_id ? 'Someone not named' : 'Not recorded'),
		how: m.kind === 'agent' ? agentOf(m) : m.kind === 'person' ? 'On a page' : '—',
		seconds: m.seconds,
		jobs: m.jobs
	}));
}
