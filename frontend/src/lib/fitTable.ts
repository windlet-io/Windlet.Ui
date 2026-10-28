import type { Attachment } from 'svelte/attachments';

export interface Fit {
	stacked: boolean;
	needed: number;
}

export function nextFit(fit: Fit, available: number, needed: number): Fit {
	if (!fit.stacked) return needed > available + 1 ? { stacked: true, needed } : fit;
	return available >= fit.needed ? { stacked: false, needed: 0 } : fit;
}

export const fitTable: Attachment<HTMLElement> = (wrapper) => {
	const table = wrapper.querySelector('table');
	if (!table) return;
	let fit: Fit = { stacked: false, needed: 0 };
	let frame = 0;
	const measure = () => {
		frame = 0;
		const next = nextFit(fit, wrapper.clientWidth, wrapper.scrollWidth);
		if (next.stacked !== fit.stacked) table.classList.toggle('stacked', next.stacked);
		fit = next;
	};
	const schedule = () => {
		if (!frame) frame = requestAnimationFrame(measure);
	};
	const observer = new ResizeObserver(schedule);
	observer.observe(wrapper);
	observer.observe(table);
	measure();
	return () => {
		observer.disconnect();
		if (frame) cancelAnimationFrame(frame);
	};
};
