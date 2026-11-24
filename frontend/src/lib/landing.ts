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

export const POINTS: Point[] = [
	{
		title: 'One command per machine',
		text: "Paste one command on a Linux box with an NVIDIA GPU. It joins your workspace and takes only your team's jobs."
	},
	{
		title: 'Your team, your machines',
		text: 'Invite people to a workspace, and see who ran what on which GPU and how busy each one is.'
	},
	{
		title: 'Built for agents',
		text: 'Claude or any MCP assistant starts a job, follows its logs and fetches its results. No SSH, no shared passwords.'
	}
];

export const TRY_IT: Point = {
	title: 'Train a small GPT on your own card',
	text: "Once a machine is on, the Playground trains a GPT from scratch on Shakespeare. Watch its loss fall, then watch it overfit. About 8 minutes on an RTX 5090."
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
