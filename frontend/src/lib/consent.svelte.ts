export type Consent = 'undecided' | 'accepted' | 'rejected';

export const CONSENT_COOKIE = 'windlet_consent';

const MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

const GOOGLE_COOKIE = /^_(gcl|ga|gid)/;

function decided(value: string | null | undefined): value is 'accepted' | 'rejected' {
	return value === 'accepted' || value === 'rejected';
}

export function cookieValue(cookies: string, name: string): string | null {
	for (const part of cookies.split(';')) {
		const [key, ...rest] = part.trim().split('=');
		if (key === name) return rest.join('=');
	}
	return null;
}

export function consentOf(cookies: string, stored: string | null, remembered: Consent): Consent {
	const fromCookie = cookieValue(cookies, CONSENT_COOKIE);
	if (decided(fromCookie)) return fromCookie;
	if (decided(stored)) return stored;
	return remembered;
}

export function googleCookies(cookies: string): string[] {
	return cookies
		.split(';')
		.map((part) => part.trim().split('=')[0] ?? '')
		.filter((name) => GOOGLE_COOKIE.test(name));
}

class ConsentState {
	status = $state<Consent | null>(null);
}

export const consent = new ConsentState();

let remembered: Consent = 'undecided';

function attempt(write: () => unknown): void {
	try {
		write();
	} catch {
		return;
	}
}

function readStored(): string | null {
	try {
		return localStorage.getItem(CONSENT_COOKIE);
	} catch {
		return null;
	}
}

export function loadConsent(): void {
	if (typeof document === 'undefined') return;
	consent.status = consentOf(document.cookie, readStored(), remembered);
}

function forgetGoogleCookies(): void {
	const host = location.hostname;
	const parent = host.split('.').slice(-2).join('.');
	for (const name of googleCookies(document.cookie)) {
		for (const domain of ['', `; domain=${host}`, `; domain=.${parent}`]) document.cookie = `${name}=; path=/; max-age=0${domain}`;
	}
}

export function decide(choice: 'accepted' | 'rejected'): void {
	const was = consent.status;
	remembered = choice;
	consent.status = choice;
	if (typeof document === 'undefined') return;
	attempt(() => (document.cookie = `${CONSENT_COOKIE}=${choice}; path=/; max-age=${MAX_AGE_SECONDS}; SameSite=Lax; Secure`));
	attempt(() => localStorage.setItem(CONSENT_COOKIE, choice));
	if (choice === 'rejected' && was === 'accepted') {
		forgetGoogleCookies();
		location.reload();
	}
}
