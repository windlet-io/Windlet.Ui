import { describe, expect, it } from 'vitest';
import { FAQ, HERO_FROM, HERO_RUN, LANDING_DESCRIPTION, LANDING_TITLE, ON_YOUR_MACHINE, OG_IMAGE_PATH, STEPS, jsonLdScript, landingJsonLd, robotsTxt, sitemapXml } from './landing';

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
		expect(needs, 'the memory is what the answer names, not a fixed 24 GiB (Windlet.Ui#205)').not.toContain('24 GiB');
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

describe('what the home page shows a visitor (Windlet.Ui#226)', () => {
	it('gives the three steps to a first job in their order', () => {
		expect(STEPS.map((s) => s.title)).toEqual(['Create an account', 'Paste one command on a GPU machine', 'Run jobs from the terminal or your agent']);
	});

	it("says what windlet-node member's README says runs on a machine", () => {
		const said = ON_YOUR_MACHINE.map((p) => `${p.title} ${p.text}`).join(' ');
		for (const fact of ['never as root', 'serves nothing inbound', 'tunnel the machine itself opens', 'unprivileged user', 'no network unless it asks']) expect(said).toContain(fact);
	});

	it("charts a real run's readings, step by step, with its lowest validation loss past the hero's first step", () => {
		const steps = HERO_RUN.readings.map(([step]) => step);
		expect(steps).toEqual([...steps].sort((a, b) => a - b));
		expect(steps.at(-1)!).toBeLessThan(HERO_RUN.steps);
		const best = HERO_RUN.readings.reduce((low, r) => (r[2] < low[2] ? r : low));
		expect(best[0]).toBeGreaterThan(HERO_FROM);
		expect(HERO_RUN.readings.filter(([step]) => step >= HERO_FROM).length).toBeGreaterThan(10);
	});
});
