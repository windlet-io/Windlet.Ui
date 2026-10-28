import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiOrigin, getBestEndpoint, getPublicOrigin } from './utils';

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

describe('getPublicOrigin', () => {
	it("is the origin of the BEST surface, BEST_ENDPOINT else SITE_URL, whatever path follows it", () => {
		env.SITE_URL = 'https://windlet.io/welcome';
		expect(getPublicOrigin()).toBe('https://windlet.io');
		env.SITE_URL = 'http://localhost:5182';
		env.BEST_ENDPOINT = 'http://localhost:5180/.well-known/best';
		expect(getPublicOrigin()).toBe('http://localhost:5180');
	});

	it('is empty when neither is set or a URL, never the placeholder', () => {
		expect(getPublicOrigin()).toBe('');
		env.SITE_URL = 'windlet.io';
		expect(getPublicOrigin()).toBe('');
		env.SITE_URL = 'https://windlet.example/';
		expect(getPublicOrigin()).toBe('');
	});

	it('falls through to SITE_URL when BEST_ENDPOINT is not an absolute URL', () => {
		env.BEST_ENDPOINT = 'windlet.io';
		env.SITE_URL = 'https://windlet.io';
		expect(getPublicOrigin()).toBe('https://windlet.io');
	});
});

describe('getBestEndpoint', () => {
	it("names the platform's origin, the root of its BEST surface, to which best adds /.well-known/best", () => {
		expect(getBestEndpoint()).toBe('https://windlet.example');
		env.SITE_URL = 'https://windlet.dev/';
		expect(getBestEndpoint()).toBe('https://windlet.dev');
		env.BEST_ENDPOINT = 'https://best.windlet.dev/';
		expect(getBestEndpoint()).toBe('https://best.windlet.dev');
	});
});
