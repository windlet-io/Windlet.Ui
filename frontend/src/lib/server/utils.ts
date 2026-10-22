import { MOCK_MODE, WINDLET_API_URL, SITE_URL, BEST_ENDPOINT } from '$app/env/private';
import { PLACEHOLDER_SITE_URL } from '#lib/config.js';

export function isMockMode(): boolean {
	return (MOCK_MODE ?? '').toLowerCase() === 'true';
}

export function getWindletApiBase(): string {
	return (WINDLET_API_URL ?? '').replace(/\/$/, '');
}

export function getApiHostRoot(): string {
	return getWindletApiBase().replace(/\/api\/[^/]+$/i, '');
}

export function getSiteUrl(): string {
	return (SITE_URL || PLACEHOLDER_SITE_URL).replace(/\/$/, '');
}

export function getBestEndpoint(): string {
	return (BEST_ENDPOINT || `${getSiteUrl()}/api/best`).replace(/\/$/, '');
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
