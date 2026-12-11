import type { Attachment } from 'svelte/attachments';

const ACTIVE = 'a, button, input, textarea, select, label, summary, form, [contenteditable]';

export function opensRow(target: EventTarget | null, selected: string): boolean {
	if (selected !== '') return false;
	const element = target as Element | null;
	if (!element || typeof element.closest !== 'function') return false;
	return element.closest(ACTIVE) === null;
}

export function foldsOnClick(toggle: () => void): Attachment<HTMLElement> {
	return (row) => {
		const click = (event: MouseEvent) => {
			if (event.defaultPrevented || event.button !== 0) return;
			if (opensRow(event.target, globalThis.getSelection?.()?.toString() ?? '')) toggle();
		};
		row.addEventListener('click', click);
		return () => row.removeEventListener('click', click);
	};
}
