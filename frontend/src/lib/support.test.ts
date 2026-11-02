import { afterEach, describe, expect, it } from 'vitest';
import type { SupportMessage } from './apiTypes';
import { browserOf, contextOf, currentTrail, draftAfterRefusal, forgetTrail, idForWords, isUnread, laterOf, recordAction, withPending } from './support';

const message = (id: string): SupportMessage => ({ id, author: 'user', message: 'hello', page: null, at: '2026-11-02T10:00:00Z' });

afterEach(() => forgetTrail());

describe('the trail a message carries', () => {
	it('keeps the last twenty things done, oldest first, each stamped and one short line', () => {
		for (let i = 0; i < 25; i++) recordAction(`step-${i}`, new Date(2026, 10, 2, 9, 30, 5));
		const trail = currentTrail();
		expect(trail).toHaveLength(20);
		expect(trail[0]).toBe('09:30:05 step-5');
		expect(trail[19]).toBe('09:30:05 step-24');

		recordAction('x'.repeat(400));
		expect(currentTrail()[19]).toHaveLength(160);
	});
});

describe('the context a message carries', () => {
	it('names only what it could see, each value bounded', () => {
		expect(contextOf({ route: '/accounts/[accountId]', online: undefined, order: null, look: '  ', title: 'x'.repeat(400) })).toEqual({ route: '/accounts/[accountId]', title: 'x'.repeat(300) });
	});

	it.each([
		['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36', 'Chrome 141 on Windows'],
		['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0', 'Edge 141 on Windows'],
		['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', 'Safari 18 on iOS'],
		['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox 140 on Linux'],
		['curl/8.0', 'curl/8.0']
	])('says the browser as a short line: %s', (agent, line) => {
		expect(browserOf(agent)).toBe(line);
	});
});

describe('the thread on the screen', () => {
	it('keeps a message sent until the reading tells it, whatever case its id comes back in', () => {
		const id = 'A1B2C3D4-0000-4000-8000-000000000001';
		expect(withPending([message('one')], [message(id)]).map((m) => m.id)).toEqual(['one', id]);
		expect(withPending([message(id.toLowerCase())], [message(id)]).map((m) => m.id)).toEqual([id.toLowerCase()]);
	});

	it('keeps the id of words the platform refused, so sending them again is one message, and other words get their own', () => {
		const mint = () => 'new';
		expect(idForWords(null, 'hello', mint)).toBe('new');
		expect(idForWords({ id: 'old', text: 'hello' }, 'hello', mint)).toBe('old');
		expect(idForWords({ id: 'old', text: 'hello' }, 'hello again', mint)).toBe('new');
	});

	it('gives refused words back without losing what was typed since', () => {
		expect(draftAfterRefusal('first', '')).toBe('first');
		expect(draftAfterRefusal('first', 'second')).toBe('first\nsecond');
	});

	it('never moves what was read back', () => {
		expect(laterOf(null, null)).toBeNull();
		expect(laterOf('2026-11-02T10:00:00Z', null)).toBe('2026-11-02T10:00:00Z');
		expect(laterOf(null, '2026-11-02T10:00:00Z')).toBe('2026-11-02T10:00:00Z');
		expect(laterOf('2026-11-02T10:00:00Z', '2026-11-02T09:00:00Z')).toBe('2026-11-02T10:00:00Z');
		expect(laterOf('2026-11-02T09:00:00Z', '2026-11-02T10:00:00Z')).toBe('2026-11-02T10:00:00Z');
	});

	it('lights the dot only for an answer newer than what was read', () => {
		expect(isUnread('support', '2026-11-02T10:00:00Z', null)).toBe(true);
		expect(isUnread('support', '2026-11-02T10:00:00Z', '2026-11-02T09:59:59Z')).toBe(true);
		expect(isUnread('support', '2026-11-02T10:00:00Z', '2026-11-02T10:00:00Z')).toBe(false);
		expect(isUnread('user', '2026-11-02T10:00:00Z', null)).toBe(false);
		expect(isUnread(null, null, null)).toBe(false);
	});
});
