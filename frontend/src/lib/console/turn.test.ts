import { beforeEach, describe, expect, it } from 'vitest';
import { consoleView } from '#lib/state/console.svelte.js';
import { applyEvent, keepWhatWasSaid, mergeItems, pageOf, readEvents, recent } from './turn';

const streamOf = (...chunks: string[]) =>
	new ReadableStream<Uint8Array>({
		start(controller) {
			for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
			controller.close();
		}
	});

describe('readEvents', () => {
	it('reads events cut across chunks, CRLF too, and skips comments and what does not parse', async () => {
		const heard: [string, unknown][] = [];
		await readEvents(streamOf(': working\n\nevent: reply\nda', 'ta: {"delta":"hi"}\r\n\r\nevent: bad\ndata: {\n\nevent: done\ndata: {}\n\n'), (name, data) => heard.push([name, data]));
		expect(heard).toEqual([
			['reply', { delta: 'hi' }],
			['done', {}]
		]);
	});
});

describe('keepWhatWasSaid', () => {
	beforeEach(() => {
		consoleView.talk = { accountId: 'a', items: [{ kind: 'reply', text: 'hello' }], approval: null };
	});

	it('keeps a stopped turn\'s words in the conversation, so the next turn knows them and they stay on the page', () => {
		consoleView.live = [{ kind: 'said', text: 'ask' }, { kind: 'step', id: 's', label: 'Reading', state: 'done' }, { kind: 'reply', text: 'part' }];
		keepWhatWasSaid();
		expect(consoleView.talk.items).toEqual([{ kind: 'reply', text: 'hello' }, { kind: 'said', text: 'ask' }, { kind: 'reply', text: 'part' }]);
		expect(consoleView.live).toEqual([{ kind: 'step', id: 's', label: 'Reading', state: 'done' }]);
	});

	it('adds nothing after a turn that ended with its items', () => {
		consoleView.live = [];
		keepWhatWasSaid();
		expect(consoleView.talk.items).toEqual([{ kind: 'reply', text: 'hello' }]);
	});

	it('leaves a waiting command last, since the next turn answers it', () => {
		const waiting = { kind: 'step' as const, id: 'c1', tool: 'send_command' };
		consoleView.talk = { accountId: 'a', items: [waiting], approval: null };
		consoleView.live = [{ kind: 'reply', text: 'part' }];
		keepWhatWasSaid();
		expect(consoleView.talk.items).toEqual([waiting]);
	});
});

describe('pageOf', () => {
	it('says the page and its tab, and leaves out the query string a code travels in', () => {
		expect(pageOf(new URL('https://windlet.io/accounts/a/orders/o?code=ABCD-EFGH#stats'))).toEqual({ path: '/accounts/a/orders/o#stats' });
		expect(pageOf(new URL('https://windlet.io/accounts/a/bill'))).toEqual({ path: '/accounts/a/bill' });
	});
});

describe('mergeItems', () => {
	it('replaces the waiting step by its id and appends the rest', () => {
		expect(mergeItems([{ kind: 'step', id: 'a', label: 'waiting' }], [{ kind: 'step', id: 'a', label: 'done' }, { kind: 'reply', text: 'ok' }])).toEqual([
			{ kind: 'step', id: 'a', label: 'done' },
			{ kind: 'reply', text: 'ok' }
		]);
	});
});

describe('recent', () => {
	it('keeps the newest that fit, and always the last one', () => {
		const said = (text: string) => ({ kind: 'said' as const, text });
		expect(recent([said('old'), said('new')], 30)).toEqual([said('new')]);
		expect(recent([said('old'), said('new')], 1)).toEqual([said('new')]);
		expect(recent([said('a'), said('b')])).toEqual([said('a'), said('b')]);
	});
});

describe('applyEvent', () => {
	beforeEach(() => {
		consoleView.live = [];
		consoleView.error = '';
		consoleView.talk = { accountId: 'a', items: [], approval: null };
	});

	it('joins the words of a reply and follows a step to its answer', () => {
		applyEvent('reply', { delta: 'Hel' });
		applyEvent('reply', { delta: 'lo' });
		applyEvent('step', { id: 's', label: 'Reading the menu' });
		applyEvent('answer', { id: 's', ok: false });
		expect(consoleView.live).toEqual([
			{ kind: 'reply', text: 'Hello' },
			{ kind: 'step', id: 's', label: 'Reading the menu', state: 'failed' }
		]);
	});

	it('keeps what the items say and lets go of what the page drew meanwhile', () => {
		applyEvent('reply', { delta: 'Hello' });
		applyEvent('items', { items: [{ kind: 'reply', text: 'Hello' }] });
		expect(consoleView.live).toEqual([]);
		expect(consoleView.talk.items).toEqual([{ kind: 'reply', text: 'Hello' }]);
	});

	it('holds an approval and an error', () => {
		applyEvent('approve', { id: 's', schema: 'run-job/1.0', warning: 'This bills you.' });
		applyEvent('error', { message: 'Your allowance for today has run out.' });
		expect(consoleView.talk.approval).toEqual({ id: 's', schema: 'run-job/1.0', warning: 'This bills you.' });
		expect(consoleView.error).toBe('Your allowance for today has run out.');
	});
});
