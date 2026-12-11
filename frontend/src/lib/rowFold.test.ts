import { afterEach, describe, expect, it, vi } from 'vitest';
import { foldsOnClick, opensRow } from './rowFold';

function inside(active: string | null) {
	return { closest: (selector: string) => (active !== null && selector.split(', ').includes(active) ? {} : null) };
}

describe('whether a click opens a row', () => {
	it('opens on a click on the row itself, its text or its cells', () => {
		expect(opensRow(inside(null) as unknown as EventTarget, '')).toBe(true);
	});

	it('leaves the row as it is on a click on a link, a button, a field or a form in it', () => {
		for (const active of ['a', 'button', 'input', 'textarea', 'select', 'label', 'summary', 'form', '[contenteditable]']) {
			expect(opensRow(inside(active) as unknown as EventTarget, '')).toBe(false);
		}
	});

	it('leaves the row as it is when the click ends a text selection', () => {
		expect(opensRow(inside(null) as unknown as EventTarget, 'checkpoint-1200')).toBe(false);
	});

	it('leaves the row as it is when the click has no element', () => {
		expect(opensRow(null, '')).toBe(false);
		expect(opensRow({} as EventTarget, '')).toBe(false);
	});
});

describe('a row that opens on a click', () => {
	afterEach(() => vi.unstubAllGlobals());

	function row() {
		const listeners = new Map<string, (event: MouseEvent) => void>();
		return {
			listeners,
			addEventListener: (type: string, listener: (event: MouseEvent) => void) => listeners.set(type, listener),
			removeEventListener: (type: string, listener: (event: MouseEvent) => void) => {
				if (listeners.get(type) === listener) listeners.delete(type);
			}
		};
	}

	function click(over: Partial<MouseEvent> = {}) {
		return { defaultPrevented: false, button: 0, target: inside(null), ...over } as unknown as MouseEvent;
	}

	it('toggles on a plain click and stops listening once removed', () => {
		const toggle = vi.fn();
		const tr = row();
		const remove = foldsOnClick(toggle)(tr as unknown as HTMLElement);
		tr.listeners.get('click')!(click());
		expect(toggle).toHaveBeenCalledTimes(1);
		(remove as () => void)();
		expect(tr.listeners.size).toBe(0);
	});

	it('ignores a click on a button in the row, another mouse button, a handled click and a selection', () => {
		const toggle = vi.fn();
		const tr = row();
		foldsOnClick(toggle)(tr as unknown as HTMLElement);
		const listener = tr.listeners.get('click')!;
		listener(click({ target: inside('button') as unknown as EventTarget }));
		listener(click({ button: 1 }));
		listener(click({ defaultPrevented: true }));
		vi.stubGlobal('getSelection', () => ({ toString: () => 'o-0902' }));
		listener(click());
		expect(toggle).not.toHaveBeenCalled();
	});
});
