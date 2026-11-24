import { describe, expect, it } from 'vitest';
import { FAQ, LANDING_DESCRIPTION, LANDING_TITLE, OG_IMAGE_PATH, jsonLdScript, landingJsonLd, robotsTxt, sitemapXml } from './landing';

const SITE = 'https://windlet.example';

describe('what the home page tells a search engine', () => {
	it('fits its title and description in what a result shows', () => {
		expect(LANDING_TITLE.length).toBeLessThanOrEqual(60);
		expect(LANDING_DESCRIPTION.length).toBeGreaterThanOrEqual(120);
		expect(LANDING_DESCRIPTION.length).toBeLessThanOrEqual(160);
	});

	it('names the organisation, the free application and every question the page answers', () => {
		const [org, app, faq] = landingJsonLd(SITE) as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];
		expect(org['@type']).toBe('Organization');
		expect(org.url).toBe(`${SITE}/`);
		expect(app['@type']).toBe('SoftwareApplication');
		expect(app.image).toBe(`${SITE}${OG_IMAGE_PATH}`);
		expect(app.offers).toEqual({ '@type': 'Offer', price: '0', priceCurrency: 'USD' });
		expect(faq['@type']).toBe('FAQPage');
		expect(faq.mainEntity).toEqual(FAQ.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })));
	});

	it('says what a machine needs as the API does, the memory floor included, and promises no check the installer does not make', () => {
		const needs = FAQ.find((q) => q.question === 'What does a machine need?')?.answer ?? '';
		for (const need of ['Linux on x86_64', 'systemd', 'NVIDIA', 'Docker with the NVIDIA container runtime', '8 GiB stay with the host']) expect(needs).toContain(need);
		expect(needs).not.toMatch(/checks|names anything missing/);
		expect(needs, 'the memory is what the answer names, not a fixed 24 GiB (spec#334)').not.toContain('24 GiB');
	});

	it('writes its structured data so no text in it can close the script', () => {
		const script = jsonLdScript({ text: '</script><script>alert(1)</script>' });
		expect(script.startsWith('<script type="application/ld+json">')).toBe(true);
		expect(script.slice(0, -'</script>'.length)).not.toContain('</');
		expect(JSON.parse(script.slice('<script type="application/ld+json">'.length, -'</script>'.length))).toEqual({ text: '</script><script>alert(1)</script>' });
	});

	it('lists the home page in the sitemap, on the site address', () => {
		const xml = sitemapXml(SITE);
		expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
		expect(xml).toContain(`<loc>${SITE}/</loc>`);
		expect(xml).not.toContain('/accounts');
	});

	it('keeps accounts out of search and names the sitemap', () => {
		const robots = robotsTxt(SITE);
		expect(robots).toContain('Disallow: /accounts/');
		expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
	});
});
