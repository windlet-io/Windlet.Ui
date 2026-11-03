import { describe, expect, it } from 'vitest';
import { blocks, inline, safeHref } from './markdown';

describe('blocks', () => {
	it('reads paragraphs, lists, headings and code', () => {
		expect(blocks('# Sizes\n\none\ntwo\n\n- a\n- b\n\n1. c\n\n```\nx  y\n```')).toEqual([
			{ kind: 'p', parts: [{ kind: 'strong', text: 'Sizes' }] },
			{ kind: 'p', parts: [{ kind: 'text', text: 'one two' }] },
			{ kind: 'ul', items: [[{ kind: 'text', text: 'a' }], [{ kind: 'text', text: 'b' }]] },
			{ kind: 'ol', items: [[{ kind: 'text', text: 'c' }]] },
			{ kind: 'pre', text: 'x  y' }
		]);
	});

	it('ends an unclosed code block with the text, as a reply still coming in has one', () => {
		expect(blocks('```\nx')).toEqual([{ kind: 'pre', text: 'x' }]);
	});
});

describe('inline', () => {
	it('reads bold, code and links', () => {
		expect(inline('a **b** `c` [d](/e)')).toEqual([
			{ kind: 'text', text: 'a ' },
			{ kind: 'strong', text: 'b' },
			{ kind: 'text', text: ' ' },
			{ kind: 'code', text: 'c' },
			{ kind: 'text', text: ' ' },
			{ kind: 'link', text: 'd', href: '/e' }
		]);
	});

	it("keeps a page's tab in a link", () => {
		expect(inline('[your account page](/accounts/a-1/account#console)')).toEqual([{ kind: 'link', text: 'your account page', href: '/accounts/a-1/account#console' }]);
	});

	it('leaves a link it will not follow as its text', () => {
		expect(inline('[x](javascript:alert)')).toEqual([{ kind: 'text', text: '[x](javascript:alert)' }]);
	});
});

describe('safeHref', () => {
	it("takes this site's pages and web addresses, nothing else", () => {
		expect(safeHref('/accounts')).toBe(true);
		expect(safeHref('https://windlet.io')).toBe(true);
		expect(safeHref('//evil.example')).toBe(false);
		expect(safeHref('/\\evil.example')).toBe(false);
		expect(safeHref('data:text/html,x')).toBe(false);
	});
});
