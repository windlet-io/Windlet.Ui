import { describe, expect, it, vi } from 'vitest';
import { linkedTo, openWhenLinked } from './linked';

function page(href: string) {
	const listeners = new Map<string, (event: Event) => void>();
	const url = new URL(href);
	return {
		location: { hash: url.hash, href: url.href },
		listeners,
		addEventListener: (type: string, listener: (event: Event) => void) => void listeners.set(type, listener),
		removeEventListener: (type: string) => void listeners.delete(type)
	};
}

const clickOn = (href: string) => ({ target: { closest: () => ({ getAttribute: () => href }) } }) as unknown as Event;

describe('a card a link names', () => {
	it('is the card whose anchor the hash names, and only that one', () => {
		expect(linkedTo('#connect', 'connect')).toBe(true);
		expect(linkedTo('#menu', 'connect')).toBe(false);
		expect(linkedTo('', undefined)).toBe(false);
		expect(linkedTo('#', '')).toBe(false);
	});

	it('opens when the hash comes to name it', () => {
		const p = page('http://localhost/');
		const open = vi.fn();
		openWhenLinked('connect', open, p);
		p.location.hash = '#menu';
		p.listeners.get('hashchange')!(new Event('hashchange'));
		expect(open).not.toHaveBeenCalled();
		p.location.hash = '#connect';
		p.listeners.get('hashchange')!(new Event('hashchange'));
		expect(open).toHaveBeenCalledOnce();
	});

	it('opens on a click of a link to it on this page, though the hash already names it and no hashchange comes', () => {
		const p = page('http://localhost/#connect');
		const open = vi.fn();
		openWhenLinked('connect', open, p);
		p.listeners.get('click')!(clickOn('/#connect'));
		expect(open).toHaveBeenCalledOnce();
		p.listeners.get('click')!(clickOn('/terms#connect'));
		p.listeners.get('click')!(clickOn('/#menu'));
		expect(open).toHaveBeenCalledOnce();
	});

	it('stops listening when the card goes', () => {
		const p = page('http://localhost/');
		openWhenLinked('connect', vi.fn(), p)();
		expect(p.listeners.size).toBe(0);
	});
});
