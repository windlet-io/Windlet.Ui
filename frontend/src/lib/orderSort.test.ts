import { describe, expect, it } from 'vitest';
import type { Order } from './apiTypes';
import { changedAt, LAST_CHANGED_FIRST, matchesSearch, nextSort, ordersShown, sortOf, sortOrders, sortText } from './orderSort';

function order(over: Partial<Order>): Order {
	return {
		job: null,
		order: 'o-1',
		cloud: 'c',
		size: 'small',
		phase: 'ended',
		attempt: 1,
		queued_at: '2026-11-13T14:00:00Z',
		started_at: '2026-11-13T14:01:00Z',
		ended_at: '2026-11-13T14:10:00Z',
		outcome: 'finished',
		reason: null,
		deadline_seconds: 7200,
		receipt: null,
		output_state: 'stored',
		...over
	};
}

const NOW = Date.parse('2026-11-13T16:00:00Z');
const whoOf = (o: Order) => (o.order === 'b' ? 'maria@example.test' : o.order === 'e' ? null : 'You');

const queued = order({ order: 'a', phase: 'queued', queued_at: '2026-11-13T15:30:00Z', started_at: null, ended_at: null, outcome: null });
const running = order({ order: 'b', phase: 'running', image: 'registry.windlet.io/playground/planted-bugs@sha256:1', started_at: '2026-11-13T15:00:00Z', ended_at: null, outcome: null });
const failed = order({ order: 'c', image: 'registry.windlet.io/playground/couch:0.4.1', outcome: 'failed', reason: 'the job exited 1', ended_at: '2026-11-13T15:45:00Z' });
const finished = order({ order: 'd', ended_at: '2026-11-13T14:10:00Z' });

describe('the order of the orders', () => {
	it('puts the last changed first by default: an end, else a start, else when it was queued', () => {
		expect(changedAt(queued)).toBe('2026-11-13T15:30:00Z');
		expect(changedAt(running)).toBe('2026-11-13T15:00:00Z');
		expect(changedAt(failed)).toBe('2026-11-13T15:45:00Z');
		expect(sortOrders([finished, running, failed, queued], LAST_CHANGED_FIRST, whoOf, NOW).map((o) => o.order)).toEqual(['c', 'a', 'b', 'd']);
	});

	it('sorts by a column either way, a row without the value last and the last changed first among equals', () => {
		expect(sortOrders([finished, failed, running], { column: 'what', descending: false }, whoOf, NOW).map((o) => o.order)).toEqual(['c', 'b', 'd']);
		expect(sortOrders([finished, failed, running], { column: 'who', descending: false }, whoOf, NOW).map((o) => o.order)).toEqual(['b', 'c', 'd']);
		expect(sortOrders([finished, failed, running], { column: 'running', descending: true }, whoOf, NOW).map((o) => o.order)).toEqual(['c', 'b', 'd']);
		expect(sortOrders([queued, running], { column: 'running', descending: false }, whoOf, NOW).map((o) => o.order)).toEqual(['b', 'a']);
		expect(sortOrders([finished, failed, running], { column: 'what', descending: true }, whoOf, NOW).map((o) => o.order)).toEqual(['b', 'c', 'd']);
		expect(sortOrders([finished, failed], { column: 'phase', descending: false }, whoOf, NOW).map((o) => o.order)).toEqual(['c', 'd']);
	});

	it('puts an order with no one recorded as its placer last under Who, either way', () => {
		const unrecorded = order({ order: 'e', ended_at: '2026-11-13T15:50:00Z' });
		expect(sortOrders([unrecorded, failed, running], { column: 'who', descending: false }, whoOf, NOW).map((o) => o.order)).toEqual(['b', 'c', 'e']);
		expect(sortOrders([unrecorded, failed, running], { column: 'who', descending: true }, whoOf, NOW).map((o) => o.order)).toEqual(['c', 'b', 'e']);
	});

	it('orders times by their instant, whatever form the API wrote them in', () => {
		const half = order({ order: 'h', ended_at: '2026-11-13T15:00:00.5Z' });
		const whole = order({ order: 'w', ended_at: '2026-11-13T15:00:00Z' });
		const offset = order({ order: 'x', ended_at: '2026-11-13T16:20:00+01:00' });
		expect(sortOrders([whole, offset, half], LAST_CHANGED_FIRST, whoOf, NOW).map((o) => o.order)).toEqual(['x', 'h', 'w']);
		const later = order({ order: 'l', started_at: '2026-11-13T10:00:00-01:00', ended_at: '2026-11-13T10:00:00Z' });
		const sooner = order({ order: 's', started_at: '2026-11-13T10:30:00Z', ended_at: '2026-11-13T12:00:00Z' });
		expect(sortOrders([sooner, later], { column: 'started', descending: true }, whoOf, NOW).map((o) => o.order)).toEqual(['l', 's']);
		expect(sortOrders([later, sooner], { column: 'started', descending: false }, whoOf, NOW).map((o) => o.order)).toEqual(['s', 'l']);
		expect(sortOrders([order({ order: 'n', ended_at: 'not a time' }), whole], LAST_CHANGED_FIRST, whoOf, NOW).map((o) => o.order)).toEqual(['w', 'n']);
		const broken = order({ order: 'n', started_at: 'not a time' });
		expect(sortOrders([broken, failed, running], { column: 'running', descending: true }, whoOf, NOW).map((o) => o.order)).toEqual(['c', 'b', 'n']);
		expect(sortOrders([broken, failed, running], { column: 'running', descending: false }, whoOf, NOW).map((o) => o.order)).toEqual(['b', 'c', 'n']);
	});

	it('turns a column around on a second click, and opens a time newest first', () => {
		expect(nextSort(LAST_CHANGED_FIRST, 'what')).toEqual({ column: 'what', descending: false });
		expect(nextSort({ column: 'what', descending: false }, 'what')).toEqual({ column: 'what', descending: true });
		expect(nextSort({ column: 'what', descending: false }, 'started')).toEqual({ column: 'started', descending: true });
	});

	it('is kept as text, and anything it cannot read is the default', () => {
		expect(sortOf(sortText({ column: 'card', descending: false }))).toEqual({ column: 'card', descending: false });
		expect(sortOf(null)).toEqual(LAST_CHANGED_FIRST);
		expect(sortOf('price:up')).toEqual(LAST_CHANGED_FIRST);
	});
});

describe('searching the orders', () => {
	it('matches every word, in any field shown: the id, what ran, who, the card, the phase and why', () => {
		expect(matchesSearch(failed, '', whoOf)).toBe(true);
		expect(matchesSearch(failed, 'couch', whoOf)).toBe(true);
		expect(matchesSearch(failed, 'COUCH failed', whoOf)).toBe(true);
		expect(matchesSearch(failed, 'exited', whoOf)).toBe(true);
		expect(matchesSearch(running, 'maria', whoOf)).toBe(true);
		expect(matchesSearch(running, 'planted running', whoOf)).toBe(true);
		expect(matchesSearch(running, 'planted ended', whoOf)).toBe(false);
	});

	it('matches an order by its name and sorts What by the name before the image (Windlet.Ui#281)', () => {
		const named = { ...failed, name: 'eval full154 on blog' };
		expect(matchesSearch(named, 'full154 blog', whoOf)).toBe(true);
		expect(matchesSearch(failed, 'full154', whoOf)).toBe(false);
		const alpha = { ...running, name: 'alpha run' };
		expect(sortOrders([failed, alpha], { column: 'what', descending: false }, whoOf, NOW).map((o) => o.order)).toEqual(['b', 'c']);
	});

	it('matches an order by the args it was sent, so orders of one image are found apart (Windlet.Ui#261)', () => {
		const scored = { ...finished, args: ['--data', '/input/data/synion/20261209-blog-eval', '--epochs', '0'] };
		expect(matchesSearch(scored, 'blog-eval', whoOf)).toBe(true);
		expect(matchesSearch(scored, 'epochs 0', whoOf)).toBe(true);
		expect(matchesSearch(finished, 'blog-eval', whoOf)).toBe(false);
	});

	it('filters, then sorts', () => {
		expect(ordersShown([finished, failed, running, queued], 'you', LAST_CHANGED_FIRST, whoOf, NOW).map((o) => o.order)).toEqual(['c', 'a', 'd']);
	});
});
