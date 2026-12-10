import { describe, expect, it } from 'vitest';
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { imageMimeOf, outputPathOf, readKeyOf, renderResults, RESULTS_MAX_BYTES, resultsBytesOf, resultsFileOf, unreadNote } from './results';

const purify = createDOMPurify(new JSDOM('').window);
const render = (markdown: string) => renderResults(markdown, purify);

describe('renderResults', () => {
	it('renders headings, tables, lists and code', () => {
		const html = render('# Found\n\n| run | loss |\n| --- | ---: |\n| a | 0.91 |\n\n- one\n- two\n\n```\nx = 1\n```\n');
		expect(html).toContain('<h1>Found</h1>');
		expect(html).toContain('<table>');
		expect(html).toContain('<td>0.91</td>');
		expect(html).toContain('<li>one</li>');
		expect(html).toContain('<pre><code>x = 1\n</code></pre>');
	});

	it('keeps where an ordered list starts', () => {
		expect(render('3. a\n4. b\n')).toContain('<ol start="3">');
	});

	it('shows raw HTML as text, never as markup', () => {
		const html = render('<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\nInline <b onclick="x()">bold</b>');
		const body = new JSDOM(html).window.document.body;
		expect(body.querySelectorAll('script, img, b').length).toBe(0);
		expect([...body.querySelectorAll('*')].flatMap((e) => e.getAttributeNames()).filter((n) => n.startsWith('on'))).toEqual([]);
		expect(body.textContent).toContain('<script>alert(1)</script>');
	});

	it('keeps https, http and mailto links, opening apart, and leaves any other link as its text', () => {
		const html = render('[a](https://example.com/x) [b](http://example.com) [c](mailto:me@example.com) [d](javascript:alert(1)) [e](data:text/html,x) [f](/accounts/x) [g](//evil.example) [h](vbscript:x)');
		expect(html).toContain('<a href="https://example.com/x" target="_blank" rel="noopener noreferrer nofollow">a</a>');
		expect(html).toContain('<a href="http://example.com" target="_blank" rel="noopener noreferrer nofollow">b</a>');
		expect(html).toContain('<a href="mailto:me@example.com" target="_blank" rel="noopener noreferrer nofollow">c</a>');
		expect(html).not.toMatch(/javascript:|data:|vbscript:|href="\/|href="\/\//i);
		for (const text of ['d', 'e', 'f', 'g', 'h']) expect(html).toContain(text);
	});

	it('marks an image of the output by its path, with no address, and leaves any other image as its alt text', () => {
		const html = render('![loss](loss.png) ![deep](./charts/eval%20set.webp) ![far](https://tracker.example/p.png) ![up](../secret.png) ![root](/etc/x.png) ![svg](chart.svg) ![data](data:image/png;base64,AAAA)');
		expect(html).toContain('<img alt="loss" data-output-path="loss.png">');
		expect(html).toContain('<img alt="deep" data-output-path="charts/eval set.webp">');
		expect(html).not.toMatch(/src=|tracker\.example|secret\.png|etc\/x|chart\.svg|base64/);
		for (const alt of ['far', 'up', 'root', 'svg', 'data']) expect(html).toContain(alt);
	});

	it('drops what the sanitiser does not allow even if the renderer let it through', () => {
		expect(render('[x](https://example.com "t\\" onmouseover=\\"alert(1)")')).not.toMatch(/onmouseover=/);
	});
});

describe('outputPathOf', () => {
	it('takes a path inside the output and refuses one that leaves it or names an address', () => {
		expect(outputPathOf('loss.png')).toBe('loss.png');
		expect(outputPathOf('./a/b.png')).toBe('a/b.png');
		expect(outputPathOf('a%20b.png')).toBe('a b.png');
		for (const bad of ['', '/abs.png', '//host/x.png', '../x.png', 'a/../../x.png', 'https://x/y.png', 'a\\b.png', 'x.png?y', 'x.png#y', '%E0%A4%A.png', 'mailto:x', 'C:x.png'])
			expect(outputPathOf(bad)).toBeNull();
	});
});

describe('imageMimeOf', () => {
	it('names the four image kinds a page shows and none other', () => {
		expect(imageMimeOf('a.PNG')).toBe('image/png');
		expect(imageMimeOf('a.jpg')).toBe('image/jpeg');
		expect(imageMimeOf('a.jpeg')).toBe('image/jpeg');
		expect(imageMimeOf('a.gif')).toBe('image/gif');
		expect(imageMimeOf('a.webp')).toBe('image/webp');
		expect(imageMimeOf('a.svg')).toBeNull();
		expect(imageMimeOf('a.png.html')).toBeNull();
	});
});

describe('resultsBytesOf', () => {
	it('counts UTF-8 bytes against the 256 KiB the platform keeps', () => {
		expect(RESULTS_MAX_BYTES).toBe(256 * 1024);
		expect(resultsBytesOf('é')).toBe(2);
		expect(resultsBytesOf('a'.repeat(10))).toBe(10);
	});
});

describe('resultsFileOf (Windlet.Ui#271)', () => {
	const file = (name: string, body: BlobPart) => new File([body], name);

	it('reads a .md file of UTF-8 text', async () => {
		expect(await resultsFileOf(file('Results.MD', '# Solved 70%\n'))).toEqual({ markdown: '# Solved 70%\n' });
	});

	it('refuses a file that is not .md, whatever it holds', async () => {
		expect(await resultsFileOf(file('results.txt', '# x'))).toEqual({ problem: 'results.txt is not a Markdown file: results are a .md file.' });
		expect(await resultsFileOf(file('loss.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47])))).toHaveProperty('problem');
	});

	it('refuses bytes that are not UTF-8, rather than decoding them to garbled text', async () => {
		expect(await resultsFileOf(file('results.md', new Uint8Array([0x23, 0x20, 0xff, 0xfe])))).toEqual({ problem: 'results.md is not UTF-8 text.' });
	});

	it('refuses a file of only spaces and newlines', async () => {
		expect(await resultsFileOf(file('results.md', '  \n\t\n'))).toEqual({ problem: 'results.md is empty.' });
	});

	it('refuses one over 256 KiB', async () => {
		expect(await resultsFileOf(file('results.md', 'a'.repeat(RESULTS_MAX_BYTES + 1)))).toHaveProperty('problem', 'results.md is over 256 KiB, the most results can hold.');
	});
});

describe('unreadNote', () => {
	it("says why the run's results.md is not shown, ending in one full stop, and nothing when it is read", () => {
		expect(unreadNote('its results.md is not valid UTF-8')).toBe('The run left a results.md that is not shown: its results.md is not valid UTF-8.');
		expect(unreadNote('its results.md is not valid UTF-8.  ')).toBe('The run left a results.md that is not shown: its results.md is not valid UTF-8.');
		expect(unreadNote(null)).toBeNull();
		expect(unreadNote('  ')).toBeNull();
	});
});

describe('readKeyOf', () => {
	it('changes with the order, its end, its output or when results were set, so each reads them again', () => {
		const at = { path: '/accounts/a/orders/o-1', ended: true, outputState: 'stored', setAt: null };
		const key = readKeyOf(at);
		expect(readKeyOf({ ...at })).toBe(key);
		for (const moved of [{ path: '/accounts/a/orders/o-2' }, { ended: false }, { outputState: 'forgotten' }, { setAt: '2026-12-10T10:00:00.000Z' }])
			expect(readKeyOf({ ...at, ...moved })).not.toBe(key);
	});
});
