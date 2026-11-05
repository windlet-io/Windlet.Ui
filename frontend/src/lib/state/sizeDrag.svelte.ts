import { pickToDrag, type OrderPick } from '#lib/catalogue.js';
import { SIZE_DRAG_TYPE } from '#lib/orderForm.js';

class SizeDragState {
	name = $state<string | null>(null);
}

export const sizeDrag = new SizeDragState();

export function startPickDrag(e: DragEvent, pick: OrderPick, label: string): void {
	e.dataTransfer?.setData(SIZE_DRAG_TYPE, pickToDrag(pick));
	e.dataTransfer?.setData('text/plain', label);
	if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
	sizeDrag.name = label;
}

export function startSizeDrag(e: DragEvent, name: string): void {
	startPickDrag(e, { kind: 'size', id: name }, name);
}

export function endSizeDrag(): void {
	sizeDrag.name = null;
}
