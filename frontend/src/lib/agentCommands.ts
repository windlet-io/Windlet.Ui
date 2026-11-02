import { BRAND } from './config';

const BEST_CLI = 'https://raw.githubusercontent.com/behavioralstate/best-cli/main';

export const INSTALL_BEST = `curl -fsSL ${BEST_CLI}/install.sh | sh`;

export const INSTALL_BEST_WINDOWS = `irm ${BEST_CLI}/install.ps1 | iex`;

const CONNECTION = BRAND.toLowerCase().replace(/[^a-z0-9-]+/g, '-');

export function signUpCommand(bestEndpoint: string): string {
	let manifest = bestEndpoint;
	try {
		const url = new URL(bestEndpoint);
		const path = url.pathname.replace(/\/+$/, '');
		manifest = url.protocol === 'https:' && path === '' ? url.host : `${url.origin}${path}/.well-known/best`;
	} catch {
		manifest = bestEndpoint;
	}
	return `best login ${CONNECTION} --manifest ${manifest}`;
}

export const RUN_A_WORKLOAD_RECIPE = `best workflows ${CONNECTION} io.windlet.workflows.run-a-job`;

export function firstWorkloadPrompt(bestEndpoint: string): string {
	const test = 'run a test workload: the image nvidia/cuda:13.0.1-base-ubuntu24.04 with the command nvidia-smi, on the smallest size, with a 5 minute deadline. Tell me the price before you order.';
	try {
		const url = new URL(bestEndpoint);
		return `Connect to my account on ${url.host} with the device workflow on ${url.origin}${url.pathname.replace(/\/+$/, '')}/.well-known/best, then ${test}`;
	} catch {
		return `Connect to my ${BRAND} account with the device workflow on ${bestEndpoint}, then ${test}`;
	}
}

export function signUpPrompt(bestEndpoint: string): string {
	try {
		const url = new URL(bestEndpoint);
		return `Sign me up on ${url.host}. Use the device workflow on ${url.origin}${url.pathname.replace(/\/+$/, '')}/.well-known/best`;
	} catch {
		return `Sign me up on ${BRAND}. Use the device workflow on ${bestEndpoint}`;
	}
}
