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

export function signUpPrompt(bestEndpoint: string): string {
	try {
		const url = new URL(bestEndpoint);
		return `Sign me up on ${url.host}. Use the device workflow on ${url.origin}${url.pathname.replace(/\/+$/, '')}/.well-known/best`;
	} catch {
		return `Sign me up on ${BRAND}. Use the device workflow on ${bestEndpoint}`;
	}
}
