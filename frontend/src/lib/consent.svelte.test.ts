import { afterEach, describe, expect, it, vi } from 'vitest';
import { consent, consentOf, CONSENT_COOKIE, cookieValue, decide, googleCookies, loadConsent } from './consent.svelte';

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

function browser(cookies: string[] = []) {
	const jar = { written: [] as string[] };
	const reload = vi.fn();
	vi.stubGlobal('document', {
		get cookie() {
			return cookies.join('; ');
		},
		set cookie(value: string) {
			jar.written.push(value);
		}
	});
	vi.stubGlobal('location', { hostname: 'windlet.io', reload });
	vi.stubGlobal('localStorage', storage());
	return { jar, reload };
}

afterEach(() => {
	vi.unstubAllGlobals();
	consent.status = null;
});

describe('the cookie answer', () => {
	it('is read from its cookie first, then from storage, and is undecided with neither', () => {
		expect(consentOf(`a=1; ${CONSENT_COOKIE}=accepted`, 'rejected', 'undecided')).toBe('accepted');
		expect(consentOf('a=1', 'rejected', 'undecided')).toBe('rejected');
		expect(consentOf(`${CONSENT_COOKIE}=maybe`, 'later', 'undecided')).toBe('undecided');
		expect(consentOf('', null, 'accepted')).toBe('accepted');
	});

	it("names only Google's cookies to forget", () => {
		expect(googleCookies('hanko=x; _gcl_au=1; windlet_consent=accepted; _ga=2; _ga_ABC=3')).toEqual(['_gcl_au', '_ga', '_ga_ABC']);
		expect(cookieValue('a=1; b=two=2', 'b')).toBe('two=2');
	});

	it('is kept for a year when given, and loads back', () => {
		const { jar } = browser();
		decide('accepted');
		expect(consent.status).toBe('accepted');
		expect(jar.written[0]).toMatch(/^windlet_consent=accepted; path=\/; max-age=31536000; SameSite=Lax; Secure$/);
		expect(localStorage.getItem(CONSENT_COOKIE)).toBe('accepted');
	});

	it("removes Google's cookies and reloads when an accept is taken back", () => {
		const { jar, reload } = browser(['hanko=s', '_gcl_au=1']);
		consent.status = 'accepted';
		decide('rejected');
		expect(consent.status).toBe('rejected');
		expect(jar.written.some((c) => c.startsWith('_gcl_au=; path=/; max-age=0'))).toBe(true);
		expect(jar.written.some((c) => c.startsWith('hanko='))).toBe(false);
		expect(reload).toHaveBeenCalledOnce();
	});

	it('reloads nothing on a first reject', () => {
		const { reload } = browser();
		decide('rejected');
		expect(reload).not.toHaveBeenCalled();
	});

	it('is unknown until the browser has been read, so the server never renders the notice', () => {
		expect(consent.status).toBeNull();
		browser(['windlet_consent=rejected']);
		loadConsent();
		expect(consent.status).toBe('rejected');
	});
});
