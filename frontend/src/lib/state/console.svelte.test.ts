import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleState } from './console.svelte.js';

function storage(held: Record<string, string> = {}) {
	return {
		held,
		getItem: (key: string) => held[key] ?? null,
		setItem: (key: string, value: string) => {
			held[key] = value;
		}
	};
}

const blocked = {
	getItem: () => {
		throw new Error('blocked');
	},
	setItem: () => {
		throw new Error('blocked');
	}
};

const DEFAULT_PLACE = { dock: 'bottom', bottom: 320, side: 420, maximized: false };
const NO_TALK = { accountId: '', items: [], approval: null };

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('the Console remembered', () => {
	it('starts closed at the bottom with no conversation when nothing is kept', () => {
		vi.stubGlobal('localStorage', storage());
		vi.stubGlobal('sessionStorage', storage());
		const view = new ConsoleState();
		expect([view.open, view.placement, view.talk]).toEqual([false, DEFAULT_PLACE, NO_TALK]);
	});

	it('reads back what was kept, and keeps what changes', () => {
		const local = storage({ 'windlet-console-place': JSON.stringify({ dock: 'left', side: 500 }) });
		const session = storage({ 'windlet-console-open': '{"open":true}', 'windlet-console-conversation': JSON.stringify({ accountId: 'a', items: [{ kind: 'said', text: 'hi' }], approval: null }) });
		vi.stubGlobal('localStorage', local);
		vi.stubGlobal('sessionStorage', session);
		const view = new ConsoleState();
		expect(view.open).toBe(true);
		expect(view.placement).toEqual({ ...DEFAULT_PLACE, dock: 'left', side: 500 });
		expect(view.talk.items).toEqual([{ kind: 'said', text: 'hi' }]);

		view.open = false;
		view.placement = { ...view.placement, maximized: true };
		view.talk = NO_TALK;
		expect(JSON.parse(session.held['windlet-console-open'] ?? 'null')).toEqual({ open: false });
		expect(JSON.parse(local.held['windlet-console-place'] ?? 'null').maximized).toBe(true);
		expect(JSON.parse(session.held['windlet-console-conversation'] ?? 'null')).toEqual(NO_TALK);
	});

	it.each(['not json', '{"items":"not a list"}', '{"accountId":3,"items":[]}', 'null'])('starts fresh over a conversation kept as %s', (kept) => {
		vi.stubGlobal('localStorage', storage());
		vi.stubGlobal('sessionStorage', storage({ 'windlet-console-conversation': kept }));
		expect(new ConsoleState().talk).toEqual(NO_TALK);
	});

	it.each(['{"dock":"top"}', '{"bottom":"tall"}', 'not json'])('sits at the bottom over a placement kept as %s', (kept) => {
		vi.stubGlobal('localStorage', storage({ 'windlet-console-place': kept }));
		vi.stubGlobal('sessionStorage', storage());
		expect(new ConsoleState().placement).toEqual(DEFAULT_PLACE);
	});

	it('still works while the browser keeps nothing', () => {
		vi.stubGlobal('localStorage', blocked);
		vi.stubGlobal('sessionStorage', blocked);
		const view = new ConsoleState();
		view.open = true;
		view.placement = { ...DEFAULT_PLACE, dock: 'right' };
		expect([view.open, view.placement.dock]).toEqual([true, 'right']);
	});

	it('still reads where there is no storage at all, as on the server', () => {
		vi.stubGlobal('localStorage', undefined);
		vi.stubGlobal('sessionStorage', undefined);
		expect(new ConsoleState().talk).toEqual(NO_TALK);
	});
});
