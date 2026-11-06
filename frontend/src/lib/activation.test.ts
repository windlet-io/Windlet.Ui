import { describe, expect, it } from 'vitest';
import { activationHref, collectedBy, formatUserCode, isRegistrationId, landingHref, landingTarget, minutesLeft, normaliseUserCode, signInDestination } from './activation';

const ME = '00000000-0000-4000-8000-000000000001';

describe('normaliseUserCode', () => {
	it('accepts the code however the person typed it', () => {
		expect(normaliseUserCode('xkcd-7946')).toBe('XKCD7946');
		expect(normaliseUserCode('XKCD 7946')).toBe('XKCD7946');
		expect(normaliseUserCode(' xkcd7946 ')).toBe('XKCD7946');
		expect(normaliseUserCode('XKCD–7946')).toBe('XKCD7946');
	});

	it('refuses anything that is not eight symbols of the alphabet', () => {
		expect(normaliseUserCode('XKCD-794')).toBe('');
		expect(normaliseUserCode('XKCD-79466')).toBe('');
		expect(normaliseUserCode('ABCD-EFGH')).toBe('');
		expect(normaliseUserCode('XKCD-7940')).toBe('');
		expect(normaliseUserCode('XKCD-7915')).toBe('');
		expect(normaliseUserCode('')).toBe('');
		expect(normaliseUserCode(null)).toBe('');
		expect(normaliseUserCode(undefined)).toBe('');
	});
});

describe('formatUserCode', () => {
	it('shows a normalised code as XXXX-XXXX and anything else as it is', () => {
		expect(formatUserCode('XKCD7946')).toBe('XKCD-7946');
		expect(formatUserCode('')).toBe('');
		expect(formatUserCode('XKC')).toBe('XKC');
	});
});

describe('isRegistrationId', () => {
	it('takes a uuid in either case and nothing looser', () => {
		expect(isRegistrationId('3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBe(true);
		expect(isRegistrationId('3F2504E0-4F89-41D3-9A0C-0305E82C3301')).toBe(true);
		expect(isRegistrationId('3f2504e04f8941d39a0c0305e82c3301')).toBe(false);
		expect(isRegistrationId('not-an-id')).toBe(false);
		expect(isRegistrationId(42)).toBe(false);
	});
});

describe('the activation paths', () => {
	it('carry the code as the agent shows it, or none', () => {
		expect(landingHref('XKCD7946')).toBe('/activate?code=XKCD-7946');
		expect(landingHref('')).toBe('/activate');
		expect(activationHref(ME, 'XKCD7946')).toBe(`/accounts/${ME}/activate?code=XKCD-7946`);
		expect(activationHref(ME, '')).toBe(`/accounts/${ME}/activate`);
	});

	it("send a signed-in person to their account's activation page and keep anyone else on the landing", () => {
		expect(landingTarget('authenticated', { accountId: ME, email: '', authenticated: true }, 'XKCD7946')).toBe(`/accounts/${ME}/activate?code=XKCD-7946`);
		expect(landingTarget('authenticated', { accountId: ME, email: '', authenticated: true }, '')).toBe(`/accounts/${ME}/activate`);
		expect(landingTarget('anonymous', { accountId: '', email: '', authenticated: false }, 'XKCD7946')).toBeNull();
		expect(landingTarget('pending', null, 'XKCD7946')).toBeNull();
	});
});

describe('signInDestination', () => {
	it('returns to the activation landing it was opened from', () => {
		expect(signInDestination('/activate')).toBe('/activate');
		expect(signInDestination('/activate?code=XKCD-7946')).toBe('/activate?code=XKCD-7946');
	});

	it('goes to the account for anything else', () => {
		expect(signInDestination('')).toBe('/accounts');
		expect(signInDestination('https://evil.example/activate')).toBe('/accounts');
		expect(signInDestination('//evil.example/activate')).toBe('/accounts');
		expect(signInDestination('/activate?code=XKCD-7946&next=//x')).toBe('/accounts');
		expect(signInDestination('/accounts/x/orders')).toBe('/accounts');
	});
});

describe('minutesLeft', () => {
	it('counts whole minutes up to the expiry and never below zero', () => {
		const now = Date.parse('2026-10-23T10:00:00Z');
		expect(minutesLeft('2026-10-23T10:15:00Z', now)).toBe(15);
		expect(minutesLeft('2026-10-23T10:00:30Z', now)).toBe(1);
		expect(minutesLeft('2026-10-23T09:59:00Z', now)).toBe(0);
		expect(minutesLeft('not a time', now)).toBe(0);
	});
});

describe('collectedBy', () => {
	const claimed = { id: 'e-2', status: 'claimed', agent: 'laptop' };
	it('holds once the approved agent claimed its key after the decision was sent (spec#246)', () => {
		expect(collectedBy(claimed, 'laptop', 'e-1')).toBe(true);
		expect(collectedBy(claimed, 'laptop', null)).toBe(true);
	});
	it('does not hold for another agent, a status short of claimed, or what was told before the decision', () => {
		expect(collectedBy(claimed, 'desktop', null)).toBe(false);
		expect(collectedBy({ ...claimed, status: 'approved' }, 'laptop', null)).toBe(false);
		expect(collectedBy(claimed, 'laptop', 'e-2')).toBe(false);
		expect(collectedBy(null, 'laptop', null)).toBe(false);
	});
});
