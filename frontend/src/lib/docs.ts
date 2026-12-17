import { INSTALL_BEST, INSTALL_BEST_WINDOWS, signUpCommand, signUpPrompt } from '#lib/agentCommands.js';
import { BRAND, PLACEHOLDER_SITE_URL } from '#lib/config.js';
import { NODE_INSTALL_COMMAND, NODE_LOG, OLD_NODE_CARRY, OLD_NODE_GUIDE, OLD_NODE_HELPER, OLD_NODE_STOP } from '#lib/nodeInstall.js';

export type Block =
	| { kind: 'p'; text: string }
	| { kind: 'list'; items: string[] }
	| { kind: 'steps'; items: string[] }
	| { kind: 'code'; text: string; note?: string }
	| { kind: 'links'; items: { href: string; label: string }[] };

export interface Section {
	heading: string;
	blocks: Block[];
}

export interface Guide {
	slug: string;
	title: string;
	headTitle: string;
	description: string;
	lead: string;
	sections: Section[];
}

export const DOCS_PATH = '/docs';

export const DOCS_TITLE = `${BRAND} docs`;

export const DOCS_HEAD_TITLE = `${BRAND} docs: your team's GPUs, run by you and your agents`;

export const DOCS_DESCRIPTION = `How to connect your team's GPU machines to ${BRAND}, run training and inference jobs on them from your AI agent, and train a small GPT in the Playground.`;

export const guideHref = (slug: string): string => `${DOCS_PATH}/${slug}`;

const RUN_A_JOB = 'io.windlet.workflows.run-a-job';
const ONBOARD = 'io.windlet.workflows.onboard-a-machine';
const RENT = 'io.windlet.workflows.rent-a-machine-on-your-cloud';

export function guides(bestEndpoint: string): Guide[] {
	return [
		{
			slug: 'connect-a-machine',
			title: 'Connect a machine',
			headTitle: `Connect a GPU machine to ${BRAND}`,
			description: `Put a Linux machine with an NVIDIA GPU on your ${BRAND} workspace with one command: what it needs, how to run the startup script, and how to see it is up.`,
			lead: `A machine of yours joins ${BRAND} as a node with one startup script. From then on it takes your account's or your workspace's jobs, and nobody else's.`,
			sections: [
				{
					heading: 'What the machine needs',
					blocks: [
						{
							kind: 'list',
							items: [
								'Linux on x86_64 with systemd: glibc 2.35 and Linux 5.8 or later, as Ubuntu 22.04 and later have.',
								'An NVIDIA GPU with its driver loaded.',
								"Docker Engine with the NVIDIA container runtime configured as Docker's nvidia runtime.",
								'curl, openssl and mkfs.ext4 (e2fsprogs).',
								"The memory the startup script's answer names for your cards (memory_gib), as /proc/meminfo's MemTotal counts it, so a machine sold as that many GB has less: 8 GiB stay with the host, and each job your cards run at once holds 4 GiB of memory by default.",
								'Disk for the system, its images and its jobs: the startup script comes with the disk and memory each card needs, and 50 GiB stay free while an image is pulled.'
							]
						},
						{
							kind: 'p',
							text: 'The installer stops and names what is missing among the tools, Docker, glibc and the kernel. It does not check the driver, the NVIDIA runtime, memory or disk, so check those first. The first command lists the card; the second lists nvidia among Docker’s runtimes. If it is not there, configure it and restart Docker.'
						},
						{ kind: 'code', text: 'nvidia-smi' },
						{ kind: 'code', text: "docker info --format '{{json .Runtimes}}'" },
						{ kind: 'code', text: 'sudo nvidia-ctk runtime configure --runtime=docker && sudo systemctl restart docker' }
					]
				},
				{
					heading: 'Bring it on from your account',
					blocks: [
						{
							kind: 'steps',
							items: [
								`Sign up on ${BRAND}. For a team, open a workspace under Workspaces, in your account's menu at the top, and invite your people: a team's machines go on its workspace. On a workspace, anyone in it brings a machine of their own on, and its owner and admins manage every machine.`,
								'Open Cards and choose Bring a machine on, under Your machines. Name the node in lowercase letters, digits and hyphens, such as lab-a, and choose Get the startup script.',
								'The script is shown once, and its token works once, until the time it shows. Save it on the machine in a file only you can read, such as windlet-node-member.sh.',
								'Run it as root on the machine. The machine makes its own key, claims the node, and starts taking jobs with nothing more to do.',
								'Open Cards: the machine shows under Your machines, up once it is heard.'
							]
						},
						{ kind: 'code', text: 'sudo sh windlet-node-member.sh', note: 'On the machine.' },
						{ kind: 'code', text: "ssh root@the-machine 'sh -s' < windlet-node-member.sh", note: 'Or from your own computer, over SSH.' }
					]
				},
				{
					heading: 'Or ask your agent',
					blocks: [
						{
							kind: 'p',
							text: `Once your agent is connected (Run a job from your AI agent says how), ask it in plain words. It follows ${BRAND}'s onboard-a-machine recipe: it names the node, keeps the script where only you can read it, runs it over SSH if you let it, and waits until the node is open.`
						},
						{ kind: 'code', text: `Bring my machine lab-a on ${BRAND}.`, note: 'Say this to your agent.' },
						{ kind: 'code', text: `best workflows windlet ${ONBOARD}`, note: 'The recipe it follows, with every step.' }
					]
				},
				{
					heading: 'No machine of your own? Rent one on your own cloud account',
					blocks: [
						{
							kind: 'p',
							text: `If your team has an account with a cloud provider that rents GPU machines as whole virtual machines, your agent can rent one there, bring it on as a node of yours and give it back when the work is done. It follows ${BRAND}'s rent-a-machine-on-your-cloud recipe. The machine is rented on your account with your credential, which stays with your agent and is never sent to ${BRAND}: your provider charges you directly, and ${BRAND} rents and charges nothing.`
						},
						{
							kind: 'list',
							items: [
								'Your agent tells you the machine and its price per hour before it rents anything, and waits for your go-ahead.',
								'The machine is charged by your provider from the moment it is made until it is deleted, whether a job runs or not. At many providers a machine shut down is still charged.',
								`If the conversation ends early, the machine stays on. Ask any agent of yours to give it back: it finds the node on ${BRAND} and the machine of the same name at your provider. Cards shows a machine that has had nothing to run for a while as idle.`,
								'A provider that rents only containers does not fit: a node needs a whole machine.'
							]
						},
						{ kind: 'code', text: `Rent a GPU machine on my cloud account and bring it on ${BRAND}.`, note: 'Say this to your agent.' },
						{ kind: 'code', text: `best workflows windlet ${RENT}`, note: 'The recipe it follows, with every step.' }
					]
				},
				{
					heading: OLD_NODE_GUIDE,
					blocks: [
						{
							kind: 'p',
							text: `A machine brought on before the node was windlet-node member runs the earlier node, Windlet.Node, and keeps working as it is. To move it over, keeping its node, its key and its settings, run these on it in order, when it is not rented, since the jobs it runs end.`
						},
						{ kind: 'code', text: OLD_NODE_STOP, note: 'Stop Windlet.Node.' },
						{ kind: 'code', text: OLD_NODE_HELPER, note: "Remove Windlet.Node's settings for its disk helper." },
						{ kind: 'code', text: OLD_NODE_CARRY, note: "Carry its settings and key into windlet-node member's." },
						{ kind: 'code', text: NODE_INSTALL_COMMAND, note: 'Install windlet-node member, which starts as the same node.' },
						{ kind: 'code', text: NODE_LOG, note: 'Read its log.' }
					]
				},
				{
					heading: 'If it does not come up',
					blocks: [
						{
							kind: 'list',
							items: [
								'A node that stays onboarding after the script ran did not start: the service log on the machine says why.',
								'A script past its time no longer works: get a new one with the same name.',
								'To stop a machine taking jobs, ask your agent to close its node: the jobs it runs end first. Ask it to retire the node when the machine goes for good.'
							]
						},
						{ kind: 'code', text: 'journalctl -u windlet-node-member', note: 'On the machine.' }
					]
				},
				{
					heading: 'Next',
					blocks: [
						{
							kind: 'links',
							items: [
								{ href: guideHref('run-a-job-from-your-agent'), label: 'Run a job from your AI agent' },
								{ href: guideHref('train-a-small-gpt'), label: 'Train a small GPT in the Playground' }
							]
						}
					]
				}
			]
		},
		{
			slug: 'run-a-job-from-your-agent',
			title: 'Run a job from your AI agent',
			headTitle: 'Run a GPU job on your own machines from your AI agent',
			description: `Connect Claude or any MCP assistant to ${BRAND} once, then let it run training and inference jobs on your team's own GPUs and follow their logs.`,
			lead: `Your agent works on ${BRAND} as you do, with a key of its own you approve once. It finds your team's machines, orders the job on one of their cards, and follows it to its end.`,
			sections: [
				{
					heading: 'Connect your agent once',
					blocks: [
						{ kind: 'p', text: 'With best, the command line: install it, then sign in. It prints a link: open it, sign up or sign in, and approve.' },
						{ kind: 'code', text: INSTALL_BEST },
						{ kind: 'code', text: INSTALL_BEST_WINDOWS, note: 'On Windows, in PowerShell.' },
						{ kind: 'code', text: signUpCommand(bestEndpoint) },
						{
							kind: 'p',
							text: 'With an AI assistant that makes web requests or runs MCP tools, say this line. It gives you a link and a short code: open it, sign in and approve it once. It keeps the key it is given, never in the conversation.'
						},
						{ kind: 'code', text: signUpPrompt(bestEndpoint), note: 'Say this to your assistant.' },
						{ kind: 'p', text: 'Every key is its own: revoke one from your account at any time, and the others keep working.' }
					]
				},
				{
					heading: 'Say what to run',
					blocks: [
						{ kind: 'code', text: "Run nvidia-smi on our team's GPU.", note: 'A first check that it all works.' },
						{ kind: 'code', text: 'Run my-org/trainer:latest with --epochs 3 on our RTX 5090, for at most an hour, and show me its logs.' },
						{
							kind: 'p',
							text: `It follows ${BRAND}'s run-a-job recipe. It finds where you work and orders on the workspace whose machines are up. It picks a card your machines have, sends the job, and reads its logs and its GPU use as it runs. It stops the job only if you ask. A job on your own machines costs nothing.`
						}
					]
				},
				{
					heading: 'What a job runs in',
					blocks: [
						{
							kind: 'list',
							items: [
								'A closed container, as uid 65534, with a read-only root: no network and no inbound port unless the order asks for them.',
								'It writes to /tmp, to /output and, for large scratch, to /work. Its inputs, from your storage, are read-only under /input.',
								'Its result is what it prints and what it leaves in /output.'
							]
						},
						{ kind: 'p', text: 'An image that downloads at start fails in the box. Run it first the way the node will, which costs nothing: what fails here fails there too.' },
						{ kind: 'code', text: 'docker run --rm --network none --read-only --tmpfs /tmp --tmpfs /output --tmpfs /work --user 65534:65534 --gpus all <image> <args>' }
					]
				},
				{
					heading: 'By hand, with best',
					blocks: [
						{ kind: 'p', text: "The same steps your agent takes, in bash or zsh. Your workspaces, with how many machines each has up; then their cards, under own_models; then the job, by its card's model; then its logs." },
						{ kind: 'code', text: 'best query windlet list-workspaces' },
						{ kind: 'code', text: 'best query windlet get-menu --tenant <workspace_id>' },
						{
							kind: 'code',
							text: `best send windlet run-job --tenant <workspace_id> --data '{"CorrelationId":"<a new uuid>","Model":"NVIDIA GeForce RTX 5090","Image":"<image>","Args":["<arg>"],"DeadlineSeconds":3600}'`
						},
						{ kind: 'code', text: 'best query windlet get-job-logs --tenant <workspace_id> -p order=<the uuid> -p wait_seconds=25' },
						{ kind: 'code', text: `best workflows windlet ${RUN_A_JOB}`, note: 'The whole recipe, every step explained.' }
					]
				},
				{
					heading: 'Next',
					blocks: [
						{
							kind: 'links',
							items: [
								{ href: guideHref('connect-a-machine'), label: 'Connect a machine' },
								{ href: guideHref('train-a-small-gpt'), label: 'Train a small GPT in the Playground' }
							]
						}
					]
				}
			]
		},
		{
			slug: 'train-a-small-gpt',
			title: 'Train a small GPT in the Playground',
			headTitle: 'Train a small GPT from scratch on your own GPU',
			description: `${BRAND}'s Playground trains a small character-level GPT on Shakespeare or your own text, on your own GPU, and charts its loss live as it learns and overfits.`,
			lead: 'A ready training run to try your GPU on: no image, no data and no code of your own. Pick the steps, start it, and watch a model learn to write like Shakespeare, then start memorising him.',
			sections: [
				{
					heading: 'What it trains',
					blocks: [
						{
							kind: 'p',
							text: 'couch is a small character-level GPT trained from random weights on a plain text. It trains on the first 90% of the text and keeps the last 10% for validation. Every 100 steps it prints its training and validation loss and a sample of what it writes, charted live in the order’s Training tab. It keeps the weights of its lowest validation loss in its output, as a checkpoint.'
						}
					]
				},
				{
					heading: 'Run it',
					blocks: [
						{
							kind: 'steps',
							items: [
								'Connect a machine first: the Playground runs on your own cards, and this run needs an NVIDIA driver that supports CUDA 13.',
								'Open Cards in your account and tap Train on Your machines, or Train on this machine on a machine’s page: it opens on Train a small GPT from scratch.',
								'Set Training steps, from 100 to 30,000: 5,000 to start.',
								'Leave Learning rate (0.0001 to 0.01, 0.001 by default) and Warm-up steps (0 to 2,000, 100 by default) as they are to start. The rate climbs over the warm-up, then eases down to a tenth of itself by the last step; keep the warm-up well short of the training steps.',
								'Leave Dropout (0 to 0.5, 0.2 by default), Weight decay (0 to 0.5, 0.1 by default) and Patience (0 to 50, 5 by default) as they are to start. The first two hold off overfitting; Patience ends the run once its validation loss has not fallen for that many evaluations, one every 100 steps, and 0 trains to the last step.',
								'Choose the training text: the Shakespeare example (1.1 MB), or a plain UTF-8 text file of yours, up to 1 GiB.',
								'Under Run it on, pick your card, and choose Train. The order opens: follow it in its Training tab.'
							]
						}
					]
				},
				{
					heading: 'How long it takes',
					blocks: [
						{
							kind: 'p',
							text: 'On an RTX 5090 a step takes about 0.09 s, so 5,000 steps take about 8 minutes and 30,000 about 46. A run stops at two hours, room for a card half as fast. It costs nothing on your own machine.'
						}
					]
				},
				{
					heading: 'What to watch for',
					blocks: [
						{
							kind: 'p',
							text: 'Both losses fall at first, and the samples turn from noise into words. Run it long and the validation loss turns up while the training loss keeps falling: the model is memorising the text rather than learning from it. That is overfitting, and the checkpoint keeps the weights from before it began. Raise Dropout or Weight decay to hold it off longer. With Patience the run ends itself once it has stopped improving, and says so in its last lines, so the card is free sooner.'
						}
					]
				},
				{
					heading: 'Talk to it, or take it away',
					blocks: [
						{
							kind: 'p',
							text: 'When the run ends, its checkpoint is listed in the Playground’s Models tab (Talk to a model on Cards), under Your models. Load it to talk to it, through the Talk to a small GPT server: it continues what you write in the style of the text it learned, a character at a time. One model is loaded at a time. To keep the run’s files, download its output from the order’s Output card, as one output.tar.gz.'
						}
					]
				},
				{
					heading: 'Fine-tune a model instead',
					blocks: [
						{
							kind: 'p',
							text: 'The Playground’s other run, Fine-tune a model to find a planted bug, trains a LoRA adapter on Qwen2.5-Coder-1.5B, a small open code model, to name the line where one operator was changed in a function. It stops at an hour.'
						}
					]
				},
				{
					heading: 'Or ask your agent',
					blocks: [
						{ kind: 'code', text: `Train a small GPT from scratch on ${BRAND} with 3,000 steps, on our team's GPU.`, note: 'Say this to your agent.' },
						{ kind: 'p', text: `It finds the run among ${BRAND}'s templates (get-templates), with what each of its arguments does, and orders it as the Playground does.` }
					]
				},
				{
					heading: 'Next',
					blocks: [
						{
							kind: 'links',
							items: [
								{ href: guideHref('connect-a-machine'), label: 'Connect a machine' },
								{ href: guideHref('run-a-job-from-your-agent'), label: 'Run a job from your AI agent' }
							]
						}
					]
				}
			]
		}
	];
}

export const GUIDE_INDEX: Pick<Guide, 'slug' | 'title' | 'description'>[] = guides(PLACEHOLDER_SITE_URL).map(({ slug, title, description }) => ({ slug, title, description }));

export const GUIDE_SLUGS = GUIDE_INDEX.map((g) => g.slug);

export function guideOf(slug: string, bestEndpoint: string): Guide | null {
	return guides(bestEndpoint).find((g) => g.slug === slug) ?? null;
}
