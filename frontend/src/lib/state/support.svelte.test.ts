import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupportThread } from '#lib/apiTypes.js';
import { forgetThread, holdThread, markRead, support } from './support.svelte';
import { CHOICE_PREFIX } from './remembered';

const ME = 'account-1';
const answered: SupportThread = {
	messages: [{ id: 'm-1', author: 'support', message: 'Looking now', page: null, at: '2026-11-02T10:00:00Z' }],
	last_message_at: '2026-11-02T10:00:00Z',
	last_author: 'support'
};

function storage(items: Record<string, string> = {}): Storage {
	return {
		getItem: (k: string) => items[k] ?? null,
		setItem: (k: string, v: string) => void (items[k] = v),
		removeItem: (k: string) => void delete items[k],
		clear: () => undefined,
		key: () => null,
		length: 0
	};
}

afterEach(() => {
	vi.unstubAllGlobals();
	forgetThread();
});

describe('the support thread on the header', () => {
	it('lights the dot for an answer not read, puts it out when read, and remembers that across a visit', () => {
		const items: Record<string, string> = {};
		vi.stubGlobal('localStorage', storage(items));
		holdThread(ME, answered);
		expect(support.unread).toBe(true);
		markRead(ME, answered.last_message_at!);
		expect(support.unread).toBe(false);
		expect(items[`${CHOICE_PREFIX}support-read:${ME}`]).toBe(answered.last_message_at);

		forgetThread();
		expect(support.unread).toBe(false);
		holdThread(ME, answered);
		expect(support.unread).toBe(false);
	});

	it('keeps an answer read when storage is blocked, on every re-read', () => {
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			}
		});
		holdThread(ME, answered);
		markRead(ME, answered.last_message_at!);
		holdThread(ME, answered);
		expect(support.unread).toBe(false);
	});

	it('forgets the thread of the account that left', () => {
		vi.stubGlobal('localStorage', storage());
		holdThread(ME, answered);
		forgetThread();
		expect([support.messages, support.lastAuthor, support.loaded]).toEqual([[], null, false]);
	});
});
