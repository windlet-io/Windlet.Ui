import { afterEach, describe, expect, it, vi } from 'vitest';
import { gtmSnippet, isGtmId, isSignUp, markSignedUp, reportSignUp, SIGNED_UP_KEY, signedUpMarked } from './analytics';

function storage(items: Record<string, string> = {}): Storage {
	return {
		getItem: (k: string) => items[k] ?? null,
		setItem: (k: string, v: string) => void (items[k] = v),
		removeItem: (k: string) => void delete items[k],
		clear: () => undefined,
		key: () => null,
		length: 0
	};
}

function pushed(): Record<string, unknown>[] {
	return (globalThis as unknown as { window: { dataLayer?: Record<string, unknown>[] } }).window.dataLayer ?? [];
}

afterEach(() => vi.unstubAllGlobals());

describe('the sign-up conversion', () => {
	it('is a registration flow that reached success, and nothing else', () => {
		expect(isSignUp({ flowName: 'registration', name: 'success' })).toBe(true);
		expect(isSignUp({ flowName: 'login', name: 'success' })).toBe(false);
		expect(isSignUp({ flowName: 'registration', name: 'passcode_confirmation' })).toBe(false);
		expect(isSignUp(undefined)).toBe(false);
	});

	it('is pushed once, on the page after the sign-up, with the email as Google matches it', () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('sessionStorage', storage());
		expect(reportSignUp('Someone@Example.com', true)).toBe(false);
		markSignedUp();
		expect(signedUpMarked()).toBe(true);
		expect(reportSignUp('  Someone@Example.com ', true)).toBe(true);
		expect(reportSignUp('Someone@Example.com', true)).toBe(false);
		expect(pushed()).toEqual([{ event: 'sign_up', user_data: { email: 'someone@example.com' } }]);
	});

	it('still counts when the account has no email to send', () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('sessionStorage', storage({ [SIGNED_UP_KEY]: '1' }));
		expect(reportSignUp('', true)).toBe(true);
		expect(pushed()).toEqual([{ event: 'sign_up' }]);
	});

	it('pushes nothing, and keeps no email in the page, without an accept, nor later when one comes', () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('sessionStorage', storage({ [SIGNED_UP_KEY]: '1' }));
		expect(reportSignUp('someone@example.com', false)).toBe(false);
		expect(signedUpMarked()).toBe(false);
		expect(reportSignUp('someone@example.com', true)).toBe(false);
		expect(pushed()).toEqual([]);
	});

	it('is never pushed when the browser keeps no session storage', () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('sessionStorage', {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			}
		});
		markSignedUp();
		expect(reportSignUp('someone@example.com', true)).toBe(false);
		expect(pushed()).toEqual([]);
	});
});

describe('Google Tag Manager', () => {
	it('loads only a container id it recognises', () => {
		expect(isGtmId('GTM-NGLQNCQC')).toBe(true);
		expect(isGtmId('')).toBe(false);
		expect(isGtmId("GTM-X');alert(1)//")).toBe(false);
	});

	it("is the container's own loader, with no other host", () => {
		const js = gtmSnippet('GTM-NGLQNCQC');
		expect(js).toContain("'GTM-NGLQNCQC'");
		expect(js.match(/https:\/\/[^/'"]+/g)).toEqual(['https://www.googletagmanager.com']);
	});
});
