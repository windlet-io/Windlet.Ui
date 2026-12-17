import { describe, expect, it } from 'vitest';
import { INSTALL_BEST, INSTALL_BEST_WINDOWS, signUpCommand, signUpPrompt } from './agentCommands';
import { DOCS_DESCRIPTION, DOCS_HEAD_TITLE, DOCS_PATH, GUIDE_SLUGS, guideHref, guideOf, guides, type Block } from './docs';
import { INDEXED_PATHS, sitemapXml } from './landing';

const ENDPOINT = 'https://windlet.example';

function guide(slug: string, endpoint = ENDPOINT) {
	const found = guideOf(slug, endpoint);
	if (!found) throw new Error(`no guide ${slug}`);
	return found;
}

const codes = (slug: string): string[] =>
	guide(slug).sections.flatMap((s) => s.blocks).flatMap((b: Block) => (b.kind === 'code' ? [b.text] : []));

const words = (slug: string): string =>
	guide(slug)
		.sections.flatMap((s) => s.blocks)
		.map((b: Block) => (b.kind === 'p' ? b.text : b.kind === 'list' || b.kind === 'steps' ? b.items.join(' ') : ''))
		.join(' ');

describe('the public docs', () => {
	it('are three guides, each on a path of its own, and an index', () => {
		expect(GUIDE_SLUGS).toEqual(['connect-a-machine', 'run-a-job-from-your-agent', 'train-a-small-gpt']);
		expect(guideOf('nope', ENDPOINT)).toBeNull();
		expect(guideHref('connect-a-machine')).toBe('/docs/connect-a-machine');
	});

	it('are all in the sitemap with the home page', () => {
		expect(INDEXED_PATHS).toEqual(['/', DOCS_PATH, ...GUIDE_SLUGS.map(guideHref)]);
		const xml = sitemapXml(ENDPOINT);
		for (const p of INDEXED_PATHS) expect(xml).toContain(`<loc>${ENDPOINT}${p}</loc>`);
	});

	it('fit each title and description in what a search result shows', () => {
		const pairs: [string, string][] = [[DOCS_HEAD_TITLE, DOCS_DESCRIPTION], ...guides(ENDPOINT).map((g): [string, string] => [g.headTitle, g.description])];
		for (const [title, description] of pairs) {
			expect(title.length).toBeLessThanOrEqual(60);
			expect(description.length).toBeGreaterThanOrEqual(110);
			expect(description.length).toBeLessThanOrEqual(160);
		}
	});

	it('give the same lines to connect an agent as the home page, on the endpoint served', () => {
		const lines = codes('run-a-job-from-your-agent');
		for (const line of [INSTALL_BEST, INSTALL_BEST_WINDOWS, signUpCommand(ENDPOINT), signUpPrompt(ENDPOINT)]) expect(lines).toContain(line);
		expect(codes('run-a-job-from-your-agent').join('\n')).not.toContain('localhost');
		const other = guide('run-a-job-from-your-agent', 'https://api.other.example');
		expect(other.sections.flatMap((s) => s.blocks).some((b) => b.kind === 'code' && b.text === signUpCommand('https://api.other.example'))).toBe(true);
	});

	it("say what a machine needs as the API's onboarding does, and promise no check the installer does not make", () => {
		const needs = words('connect-a-machine');
		for (const need of ['Linux on x86_64 with systemd', 'glibc 2.35', 'Linux 5.8', 'NVIDIA container runtime', 'mkfs.ext4', 'memory_gib', 'MemTotal', '8 GiB stay with the host', '50 GiB'])
			expect(needs).toContain(need);
		expect(needs).toContain('It does not check the driver, the NVIDIA runtime, memory or disk');
		expect(needs, 'no fixed figure beside the answer, which names the memory (Windlet.Ui#205)').not.toContain('24 GiB');
		expect(codes('connect-a-machine')).toContain('journalctl -u windlet-node-member');
	});

	it('send to an agent what no page does, and check an image with every mount a job writes to', () => {
		expect(words('connect-a-machine')).toContain('ask your agent to close its node');
		expect(codes('run-a-job-from-your-agent')).toContain(
			'docker run --rm --network none --read-only --tmpfs /tmp --tmpfs /output --tmpfs /work --user 65534:65534 --gpus all <image> <args>'
		);
		expect(words('train-a-small-gpt')).toContain('CUDA 13');
		expect(words('connect-a-machine')).toContain('Open Cards and choose Bring a machine on');
		expect(words('connect-a-machine')).not.toContain('Open Node keys');
		expect(words('connect-a-machine')).toContain('the machine shows under Your machines');
		for (const guide of ['connect-a-machine', 'run-a-job-from-your-agent']) expect(words(guide)).not.toMatch(/Nodes (shows|:)|Open Nodes/);
	});

	it('name the recipes an agent follows by their ids', () => {
		expect(codes('connect-a-machine')).toContain('best workflows windlet io.windlet.workflows.onboard-a-machine');
		expect(codes('connect-a-machine')).toContain('best workflows windlet io.windlet.workflows.rent-a-machine-on-your-cloud');
		expect(codes('run-a-job-from-your-agent')).toContain('best workflows windlet io.windlet.workflows.run-a-job');
	});

	it('say a machine rented on your own cloud account is yours to pay for and to give back, your credential never sent (Windlet.Ui#203)', () => {
		const text = words('connect-a-machine');
		for (const said of ['never sent to', 'charges you directly', 'price per hour before it rents anything', 'until it is deleted', 'machine shut down is still charged', 'rents only containers does not fit', 'as idle']) expect(text).toContain(said);
	});

	it("order a job with run-job's own fields, on the workspace's tenant", () => {
		const send = codes('run-a-job-from-your-agent').find((c) => c.startsWith('best send windlet run-job')) ?? '';
		const payload = JSON.parse(send.slice(send.indexOf("'") + 1, send.lastIndexOf("'"))) as Record<string, unknown>;
		expect(Object.keys(payload).sort()).toEqual(['Args', 'CorrelationId', 'DeadlineSeconds', 'Image', 'Model']);
		expect(send).toContain('--tenant <workspace_id>');
	});

	it('say what the couch template takes and how long it runs, as the template says', () => {
		const text = words('train-a-small-gpt');
		for (const fact of ['100 to 30,000', '5,000 to start', '1.1 MB', 'up to 1 GiB', 'about 0.09 s', 'about 8 minutes', 'about 46', 'two hours', 'first 90%']) expect(text).toContain(fact);
	});

	it('say what the Playground now offers beside the run: its settings, the Models tab, the output and the fine-tune (Windlet.Ui#216)', () => {
		const text = words('train-a-small-gpt');
		for (const fact of ['Learning rate', '0.0001 to 0.01', 'Warm-up steps', '0 to 2,000', 'Dropout', '0 to 0.5, 0.2 by default', 'Weight decay', '0 to 0.5, 0.1 by default', 'Patience', '0 to 50, 5 by default', 'one every 100 steps', 'Models tab', 'Your models', 'Talk to a small GPT', 'One model is loaded at a time', 'output.tar.gz', 'Fine-tune a model to find a planted bug', 'LoRA', 'an hour'])
			expect(text).toContain(fact);
	});

	it('reach the Playground from Cards and a machine’s page, since it left the rail (Windlet.Ui#233)', () => {
		const text = words('train-a-small-gpt');
		for (const fact of ['tap Train on Your machines', 'Train on this machine', 'Talk to a model on Cards']) expect(text).toContain(fact);
		expect(text).not.toContain('Open Playground');
	});

	it('link only to guides that exist', () => {
		const hrefs = guides(ENDPOINT).flatMap((g) => g.sections.flatMap((s) => s.blocks)).flatMap((b) => (b.kind === 'links' ? b.items.map((i) => i.href) : []));
		expect(hrefs.length).toBeGreaterThan(0);
		for (const href of hrefs) expect(GUIDE_SLUGS.map(guideHref)).toContain(href);
	});
});
