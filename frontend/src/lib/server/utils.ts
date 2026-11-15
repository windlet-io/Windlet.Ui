import { MOCK_MODE, WINDLET_API_URL, WINDLET_GATEWAY_DOMAIN, SITE_URL, BEST_ENDPOINT } from '$app/env/private';
import { PLACEHOLDER_SITE_URL } from '#lib/config.js';

export function isMockMode(): boolean {
	return (MOCK_MODE ?? '').toLowerCase() === 'true';
}

export function gatewayDomainOf(raw: string | undefined): string | null {
	const domain = (raw ?? '').trim().toLowerCase();
	if (!domain) return '';
	return domain === 'localhost' || /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain) ? domain : null;
}

export function getGatewayDomain(): string | null {
	return gatewayDomainOf(WINDLET_GATEWAY_DOMAIN);
}

export function getApiOrigin(): string {
	try {
		const url = new URL(WINDLET_API_URL ?? '');
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : '';
	} catch {
		return '';
	}
}

export function getSiteUrl(): string {
	return (SITE_URL || PLACEHOLDER_SITE_URL).replace(/\/$/, '');
}

function publicOriginOf(address: string | undefined): string {
	try {
		const url = new URL(address ?? '');
		return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== new URL(PLACEHOLDER_SITE_URL).origin ? url.origin : '';
	} catch {
		return '';
	}
}

export function getPublicOrigin(): string {
	return publicOriginOf(BEST_ENDPOINT) || publicOriginOf(SITE_URL);
}

export function getBestEndpoint(): string {
	return (BEST_ENDPOINT || getSiteUrl()).replace(/\/$/, '');
}

export function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'no-cache, no-store, must-revalidate',
			...extraHeaders
		}
	});
}
