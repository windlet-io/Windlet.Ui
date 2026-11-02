import { SIZE_DRAG_TYPE } from '#lib/orderForm.js';

class SizeDragState {
	name = $state<string | null>(null);
}

export const sizeDrag = new SizeDragState();

/** A size picked up from the menu, in either of its views. */
export function startSizeDrag(e: DragEvent, name: string): void {
	e.dataTransfer?.setData(SIZE_DRAG_TYPE, name);
	e.dataTransfer?.setData('text/plain', name);
	if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
	sizeDrag.name = name;
}

export function endSizeDrag(): void {
	sizeDrag.name = null;
}
