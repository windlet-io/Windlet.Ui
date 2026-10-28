import type { Attachment } from 'svelte/attachments';

export function columnsFit(available: number, needed: number): boolean {
	return needed <= available + 1;
}

export const fitTable: Attachment<HTMLElement> = (wrapper) => {
	const table = wrapper.querySelector('table');
	if (!table) return;
	let frame = 0;
	const measure = () => {
		frame = 0;
		table.classList.remove('stacked');
		table.classList.toggle('stacked', !columnsFit(wrapper.clientWidth, wrapper.scrollWidth));
	};
	const schedule = () => {
		if (!frame) frame = requestAnimationFrame(measure);
	};
	const observer = new ResizeObserver(schedule);
	observer.observe(wrapper);
	observer.observe(table);
	const mutations = new MutationObserver(schedule);
	mutations.observe(table, { childList: true, subtree: true, characterData: true });
	measure();
	return () => {
		observer.disconnect();
		mutations.disconnect();
		if (frame) cancelAnimationFrame(frame);
	};
};
