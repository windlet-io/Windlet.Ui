import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiOrigin, getBestEndpoint } from './utils';

const env = vi.hoisted(() => ({ WINDLET_API_URL: '', SITE_URL: '', BEST_ENDPOINT: '' }));

vi.mock('$app/env/private', () => ({
	MOCK_MODE: '',
	get WINDLET_API_URL() {
		return env.WINDLET_API_URL;
	},
	get SITE_URL() {
		return env.SITE_URL;
	},
	get BEST_ENDPOINT() {
		return env.BEST_ENDPOINT;
	},
	HANKO_API_URL: ''
}));

afterEach(() => {
	env.WINDLET_API_URL = '';
	env.SITE_URL = '';
	env.BEST_ENDPOINT = '';
});

describe('getApiOrigin', () => {
	it("reads the API's origin from WINDLET_API_URL, whatever path follows it", () => {
		env.WINDLET_API_URL = 'http://localhost:5180/';
		expect(getApiOrigin()).toBe('http://localhost:5180');
		env.WINDLET_API_URL = 'https://api.windlet.example/api/windlet';
		expect(getApiOrigin()).toBe('https://api.windlet.example');
	});

	it('is empty when unset or not a URL', () => {
		expect(getApiOrigin()).toBe('');
		env.WINDLET_API_URL = 'localhost:5180';
		expect(getApiOrigin()).toBe('');
		env.WINDLET_API_URL = 'not a url';
		expect(getApiOrigin()).toBe('');
	});
});

describe('getBestEndpoint', () => {
	it("names the platform's root manifest on the site's origin, where the colocated API serves it", () => {
		expect(getBestEndpoint()).toBe('https://windlet.example/.well-known/best');
		env.SITE_URL = 'https://windlet.dev/';
		expect(getBestEndpoint()).toBe('https://windlet.dev/.well-known/best');
		env.BEST_ENDPOINT = 'https://best.windlet.dev/.well-known/best/';
		expect(getBestEndpoint()).toBe('https://best.windlet.dev/.well-known/best');
	});
});
