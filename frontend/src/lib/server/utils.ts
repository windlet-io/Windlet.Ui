import { env } from '$env/dynamic/private';
import { PLACEHOLDER_SITE_URL } from '$lib/config';

export function isMockMode(): boolean {
	return (env.MOCK_MODE ?? '').toLowerCase() === 'true';
}

export function getWindletApiBase(): string {
	return (env.WINDLET_API_URL ?? '').replace(/\/$/, '');
}

export function getApiHostRoot(): string {
	return getWindletApiBase().replace(/\/api\/[^/]+$/i, '');
}

export function getSiteUrl(): string {
	return (env.SITE_URL || PLACEHOLDER_SITE_URL).replace(/\/$/, '');
}

export function getBestEndpoint(): string {
	return (env.BEST_ENDPOINT || `${getSiteUrl()}/api/best`).replace(/\/$/, '');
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
