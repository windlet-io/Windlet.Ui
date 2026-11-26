import { BRAND, COMPANY } from '#lib/config.js';
import { DOCS_PATH, GUIDE_SLUGS, guideHref } from '#lib/docs.js';

export const LANDING_TITLE = `${BRAND}: run AI jobs on your team's own GPUs`;

export const LANDING_DESCRIPTION =
	"Connect your team's GPU machines with one command, then run training and inference on them from the terminal or through your AI agent, with live logs. Free.";

export const OG_IMAGE_PATH = '/assets/og.png';

export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export interface Point {
	title: string;
	text: string;
}

/** The three steps to a first job, in the order a visitor takes them. */
export const STEPS: Point[] = [
	{
		title: 'Create an account',
		text: 'Free while in beta. Work alone, or make a workspace and invite your team.'
	},
	{
		title: 'Paste one command on a GPU machine',
		text: 'On a Linux box with an NVIDIA GPU, the one command your account gives you joins it to your account or workspace. From then on it takes only your jobs.'
	},
	{
		title: 'Run jobs from the terminal or your agent',
		text: 'Start a job, follow its logs live and fetch its results, from best, the command line, or from Claude or any MCP assistant you approve. No SSH, no shared passwords.'
	}
];

/** What the one command puts on a machine, as Windlet.Node's README says it. */
export const ON_YOUR_MACHINE: Point[] = [
	{
		title: 'One service, not root',
		text: 'The command installs windlet-node as a system service that runs under a user of its own, never as root.'
	},
	{
		title: 'No open port',
		text: 'The machine serves nothing inbound: it connects out to Windlet, and a job that answers on a port does so down a tunnel the machine itself opens.'
	},
	{
		title: 'Each job in a closed container',
		text: 'A job runs as an unprivileged user, reads only its own inputs and writes only its own output and scratch space, with no network unless it asks for one.'
	},
	{
		title: 'Only your jobs',
		text: "A machine takes the jobs of your account or workspace and nobody else's: you, the people you invite and the agents you approve."
	}
];

/**
 * A real couch run on windlet.io, read from its Training tab: 2,000 steps on an A100 40GB in spec#339's proof, at the template's
 * settings of the day. Each reading is [step, loss, val_loss].
 */
export const HERO_RUN = {
	model: 'NVIDIA A100 40GB',
	steps: 2000,
	readings: [
		[0, 4.19, 4.199],
		[100, 2.422, 2.45],
		[200, 2.034, 2.112],
		[300, 1.715, 1.878],
		[400, 1.54, 1.739],
		[500, 1.423, 1.626],
		[600, 1.344, 1.567],
		[700, 1.294, 1.546],
		[800, 1.232, 1.518],
		[900, 1.189, 1.501],
		[1000, 1.153, 1.474],
		[1100, 1.112, 1.499],
		[1200, 1.067, 1.499],
		[1300, 1.024, 1.507],
		[1400, 0.981, 1.529],
		[1500, 0.951, 1.538],
		[1600, 0.922, 1.542],
		[1700, 0.88, 1.573],
		[1800, 0.861, 1.589],
		[1900, 0.825, 1.592]
	] as const satisfies readonly (readonly [number, number, number])[]
};

/** The hero's chart starts past the first fall, so the two losses parting stays legible at its height. */
export const HERO_FROM = 200;

export const TRY_IT: Point = {
	title: 'Train a small GPT on your own card',
	text: "Once a machine is on, the Playground trains a GPT from scratch on Shakespeare, charted live as above. About 8 minutes on an RTX 5090."
};

export interface Question {
	question: string;
	answer: string;
}

export const FAQ: Question[] = [
	{
		question: 'What does it cost?',
		answer: `Nothing. ${BRAND} is free while it is in beta: your jobs run on your own machines, and nobody is charged for them.`
	},
	{
		question: 'What does a machine need?',
		answer:
			'Linux on x86_64 with systemd (Ubuntu 22.04 or later), an NVIDIA GPU with its driver, Docker with the NVIDIA container runtime, and memory for the system and its jobs: 8 GiB stay with the host and each job run at once holds 4 GiB by default. When you add a machine, Windlet tells you the disk and memory its cards need.'
	},
	{
		question: 'Can my AI agent run the jobs?',
		answer: `Yes. Install best, the command line, or tell your assistant one line: after you approve it once, it starts jobs, reads their logs and fetches their results through ${BRAND}'s API, and never sees your password.`
	},
	{
		question: 'What can a job see?',
		answer:
			"Only its own inputs, read-only, its own output and scratch space, in a closed container with no network and no inbound port unless it asks for one. Your files are reachable only with your account's credentials, and we never train models on them."
	},
	{
		question: 'Who can use my machines?',
		answer: "Only your workspace: you and the people you invite, and the agents you approve. A machine takes your team's jobs and nobody else's."
	}
];

export function landingJsonLd(siteUrl: string): Record<string, unknown>[] {
	const url = `${siteUrl}/`;
	return [
		{
			'@context': 'https://schema.org',
			'@type': 'Organization',
			name: BRAND,
			legalName: COMPANY.name,
			url,
			logo: `${siteUrl}/assets/logo.svg`,
			email: COMPANY.support
		},
		{
			'@context': 'https://schema.org',
			'@type': 'SoftwareApplication',
			name: BRAND,
			url,
			description: LANDING_DESCRIPTION,
			applicationCategory: 'DeveloperApplication',
			operatingSystem: 'Linux',
			image: `${siteUrl}${OG_IMAGE_PATH}`,
			offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
		},
		{
			'@context': 'https://schema.org',
			'@type': 'FAQPage',
			mainEntity: FAQ.map((q) => ({
				'@type': 'Question',
				name: q.question,
				acceptedAnswer: { '@type': 'Answer', text: q.answer }
			}))
		}
	];
}

export function jsonLdScript(data: unknown): string {
	return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

export const INDEXED_PATHS: readonly string[] = ['/', DOCS_PATH, ...GUIDE_SLUGS.map(guideHref)];

export function sitemapXml(siteUrl: string): string {
	const urls = INDEXED_PATHS.map((p) => `\t<url><loc>${siteUrl}${p}</loc></url>`).join('\n');
	return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function robotsTxt(siteUrl: string): string {
	return `User-agent: *\nDisallow: /accounts/\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}
