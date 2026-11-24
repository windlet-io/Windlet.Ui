import { afterEach, describe, expect, it, vi } from 'vitest';
import { moveAfterSignUp, signUpFlow, signUpLanding, layoutReportsSignUp, SIGN_UP_WAIT_MS, signUpReported, forgetNavigation, gtmSnippet, isGtmId, isNewPage, noteNavigation, referrerFor, isSignUp, markSignedUp, pagePath, pageView, primePageView, reportPageView, reportSignUp, SIGNED_UP_KEY, signedUpMarked, startTags } from './analytics';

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

afterEach(() => {
	vi.unstubAllGlobals();
	forgetNavigation();
});

describe('the sign-up conversion', () => {
	it('is a registration flow that reached success, and nothing else', () => {
		expect(isSignUp({ flowName: 'registration', name: 'success' })).toBe(true);
		expect(isSignUp({ flowName: 'login', name: 'success' })).toBe(false);
		expect(isSignUp({ flowName: 'registration', name: 'passcode_confirmation' })).toBe(false);
		expect(isSignUp(undefined)).toBe(false);
	});

	it('is marked when the session is created during a registration, whether or not its success is told before the page leaves', () => {
		let marks = 0;
		const raced = signUpFlow(() => void marks++);
		raced.seen({ flowName: 'registration', name: 'registration_init' });
		raced.acting({ flowName: 'registration', name: 'registration_init' });
		raced.seen({ flowName: 'registration', name: 'passcode_confirmation' });
		expect(marks).toBe(0);
		raced.acting({ flowName: 'registration', name: 'passcode_confirmation' });
		raced.sessionCreated();
		expect(marks).toBe(1);

		marks = 0;
		const told = signUpFlow(() => void marks++);
		told.seen({ flowName: 'registration', name: 'success' });
		expect(marks).toBe(1);
	});

	it('is never marked by a sign-in, nor by a registration left for a sign-in', () => {
		let marks = 0;
		const signIn = signUpFlow(() => void marks++);
		signIn.seen({ flowName: 'login', name: 'login_init' });
		signIn.seen({ flowName: 'login', name: 'success' });
		signIn.sessionCreated();
		const wentBack = signUpFlow(() => void marks++);
		wentBack.seen({ flowName: 'registration', name: 'registration_init' });
		wentBack.seen({ flowName: 'login', name: 'login_init' });
		wentBack.seen(undefined);
		wentBack.sessionCreated();
		signUpFlow(() => void marks++).sessionCreated();
		expect(marks).toBe(0);
	});

	it('is not marked by a session another tab created while this one sat on a registration step', () => {
		let marks = 0;
		const idle = signUpFlow(() => void marks++);
		idle.acting({ flowName: 'registration', name: 'registration_init' });
		idle.seen({ flowName: 'registration', name: 'passcode_confirmation' });
		idle.sessionCreated();
		expect(marks).toBe(0);
		const signInElsewhere = signUpFlow(() => void marks++);
		signInElsewhere.acting({ flowName: 'login', name: 'login_init' });
		signInElsewhere.sessionCreated();
		expect(marks).toBe(0);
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

describe('the sign-up on the accounts landing', () => {
	it('waits for the tags to have sent it before the page moves to the account', async () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('sessionStorage', storage());
		markSignedUp();
		let moved = false;
		vi.useFakeTimers();
		try {
			const reported = signUpReported('a@b.co', true, SIGN_UP_WAIT_MS, true).then(() => (moved = true));
			await Promise.resolve();
			expect(moved).toBe(false);
			const push = pushed()[0] as { event: string; eventCallback: () => void; eventTimeout: number };
			expect(push.event).toBe('sign_up');
			expect(push.eventTimeout).toBe(SIGN_UP_WAIT_MS);
			push.eventCallback();
			await reported;
			expect(moved).toBe(true);
			expect(vi.getTimerCount()).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});

	it('moves only once the sign-up is reported, never after the visitor has left, and at once for a returning one', async () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('sessionStorage', storage());
		const order: string[] = [];
		const report = async () => void order.push('reported');
		const move = async () => void order.push('moved');
		markSignedUp();
		expect(await moveAfterSignUp('a@b.co', true, () => true, move, report)).toBe(true);
		expect(order).toEqual(['reported', 'moved']);
		order.length = 0;
		markSignedUp();
		expect(await moveAfterSignUp('a@b.co', true, () => false, move, report)).toBe(false);
		expect(order).toEqual(['reported']);
		order.length = 0;
		sessionStorage.removeItem(SIGNED_UP_KEY);
		expect(await moveAfterSignUp('a@b.co', true, () => true, move, report)).toBe(true);
		expect(order).toEqual(['moved']);
	});

	it('moves a landing once while it waits, and never once the visitor has left it', async () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('sessionStorage', storage());
		let reported = () => {};
		const report = () => new Promise<void>((done) => (reported = done));
		const go = vi.fn(async () => {});
		markSignedUp();
		const landing = signUpLanding(report);
		const first = landing.move('a@b.co', true, go);
		expect(await landing.move('a@b.co', true, go)).toBe(false);
		landing.leave();
		reported();
		expect(await first).toBe(false);
		expect(await landing.move('a@b.co', true, go)).toBe(false);
		expect(go).not.toHaveBeenCalled();
		const stays = signUpLanding(async () => {});
		expect(await stays.move('a@b.co', true, go)).toBe(true);
		expect(go).toHaveBeenCalledOnce();
	});

	it('moves on after the wait when no tag answers, and at once with nothing to send', async () => {
		vi.useFakeTimers();
		try {
			vi.stubGlobal('window', {});
			vi.stubGlobal('sessionStorage', storage());
			markSignedUp();
			let moved = false;
			const reported = signUpReported('a@b.co', true, SIGN_UP_WAIT_MS, true).then(() => (moved = true));
			await vi.advanceTimersByTimeAsync(SIGN_UP_WAIT_MS - 1);
			expect(moved).toBe(false);
			await vi.advanceTimersByTimeAsync(1);
			await reported;
			expect(moved).toBe(true);
			markSignedUp();
			await signUpReported('a@b.co', false, SIGN_UP_WAIT_MS, true);
			await signUpReported('a@b.co', true, SIGN_UP_WAIT_MS, true);
			expect(pushed()).toHaveLength(1);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('who reports a sign-up', () => {
	it('is the landing a sign-up arrives on, /accounts or /activate, and the layout anywhere else', () => {
		expect(layoutReportsSignUp('/activate')).toBe(false);
		expect(layoutReportsSignUp('/')).toBe(true);
		expect(layoutReportsSignUp('/accounts')).toBe(false);
		expect(layoutReportsSignUp('/accounts/[accountId]')).toBe(false);
		expect(layoutReportsSignUp('/accounts/[accountId]/nodes/[id]')).toBe(false);
		expect(layoutReportsSignUp('/accountsettings')).toBe(true);
		expect(layoutReportsSignUp(null)).toBe(false);
	});

	it('moves on at once when no container is loaded, still counting the sign-up as reported', async () => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('sessionStorage', storage());
		markSignedUp();
		await signUpReported('a@b.co', true, SIGN_UP_WAIT_MS, false);
		expect(pushed()).toEqual([{ event: 'sign_up', user_data: { email: 'a@b.co' } }]);
		expect(signedUpMarked()).toBe(false);
	});
});

describe('a page view', () => {
	const at = (path: string) => new URL(`https://windlet.io${path}`);

	it('names the route, never the account, node, order or upload in it', () => {
		const view = pageView(
			{ id: '/accounts/[accountId]/nodes/[id]', status: 200, params: { accountId: 'acc-123', id: 'node-9' }, url: at('/accounts/acc-123/nodes/node-9?tab=logs#x') },
			'gpu-box-01 · Windlet'
		);
		expect(view).toEqual({ page_location: 'https://windlet.io/accounts/[accountId]/nodes/[id]', page_title: '/accounts/[accountId]/nodes/[id]' });
		expect(JSON.stringify(view)).not.toMatch(/acc-123|node-9|gpu-box|logs/);
	});

	it("keeps a guide's slug, the public page's title and only the campaign of the query", () => {
		expect(pageView({ id: '/docs/[slug]', status: 200, params: { slug: 'agents' }, url: at('/docs/agents?utm_source=x&token=secret&gclid=1') }, 'Agents · Windlet')).toEqual({
			page_location: 'https://windlet.io/docs/agents?utm_source=x',
			page_title: 'Agents · Windlet'
		});
		expect(pagePath({ id: '/', status: 200, params: {}, url: at('/') })).toBe('/');
		expect(pagePath({ id: '/(app)/x/[[lang=locale]]/[...rest]', status: 200, params: { lang: 'en', rest: 'a/b' }, url: at('/x/en/a/b') })).toBe('/x/[lang]/[rest]');
		expect(pagePath({ id: null, status: 404, params: {}, url: at('/accounts/acc-123/nope') })).toBe('/not-found');
	});

	it('is pushed only with an accept', () => {
		vi.stubGlobal('window', {});
		const route = { id: '/privacy', status: 200, params: {}, url: at('/privacy') };
		expect(reportPageView(route, 'Privacy · Windlet', false)).toBe(false);
		expect(pushed()).toEqual([]);
		expect(reportPageView(route, 'Privacy · Windlet', true)).toBe(true);
		expect(pushed()).toEqual([{ event: 'windlet_page_view', page_location: 'https://windlet.io/privacy', page_title: 'Privacy · Windlet' }]);
	});

	it('names a page that failed by its failure, never the address typed', () => {
		const at500 = pageView({ id: '/accounts/[accountId]', status: 500, params: { accountId: 'acc-123' }, url: at('/accounts/acc-123') }, 'Error');
		expect(at500.page_location).toBe('https://windlet.io/error');
		expect(pagePath({ id: '/docs/[slug]', status: 403, params: { slug: 'x' }, url: at('/docs/x') })).toBe('/error');
	});

	it('comes from the entry referrer until the visitor moves, then from the page they left', () => {
		expect(referrerFor('https://www.google.com/search?q=gpu')).toBe('https://www.google.com/search?q=gpu');
		expect(referrerFor('')).toBe('');
		noteNavigation(null);
		expect(referrerFor('')).toBe('');
		noteNavigation(at('/accounts/acc-123/nodes'));
		expect(referrerFor('https://www.google.com/')).toBe('https://windlet.io/accounts/acc-123/nodes');
		expect(pageView({ id: '/cookies', status: 200, params: {}, url: at('/cookies') }, 'Cookies', referrerFor('https://www.google.com/')).page_referrer).toBe('https://windlet.io/');
	});

	it('names a page that failed not found, never the address typed', () => {
		const view = pageView({ id: '/docs/[slug]', status: 404, params: { slug: 'someone@example.com' }, url: at('/docs/someone@example.com') }, '404');
		expect(view.page_location).toBe('https://windlet.io/not-found');
		expect(JSON.stringify(view)).not.toMatch(/someone|example/);
	});

	it('gives the referrer as its site alone, and none when there is none', () => {
		const route = { id: '/', status: 200, params: {}, url: at('/') };
		expect(pageView(route, 'Windlet', 'https://windlet.io/accounts/acc-123/nodes/node-9').page_referrer).toBe('https://windlet.io/');
		expect(pageView(route, 'Windlet', 'https://www.google.com/search?q=gpu').page_referrer).toBe('https://www.google.com/');
		expect(pageView(route, 'Windlet', '')).not.toHaveProperty('page_referrer');
		expect(pageView(route, 'Windlet', 'android-app://com.google.android.gm/')).not.toHaveProperty('page_referrer');
	});

	it('is primed before the container loads, without an event, then pushed once', () => {
		vi.stubGlobal('window', {});
		const route = { id: '/accounts/[accountId]', status: 200, params: { accountId: 'acc-123' }, url: at('/accounts/acc-123') };
		let seenOnLoad: Record<string, unknown>[] = [];
		startTags(route, 'acc-123 · Windlet', '', () => (seenOnLoad = [...pushed()]));
		const view = { page_location: 'https://windlet.io/accounts/[accountId]', page_title: '/accounts/[accountId]' };
		expect(seenOnLoad).toEqual([view]);
		expect(pushed()).toEqual([view, { event: 'windlet_page_view', ...view }]);
	});

	it('is primed only in a browser', () => {
		vi.stubGlobal('window', undefined);
		expect(() => primePageView({ id: '/', status: 200, params: {}, url: at('/') }, 'Windlet')).not.toThrow();
	});

	it('counts a new page after the first, never a tab, hash or query change on the same one', () => {
		expect(isNewPage('link', at('/'), at('/pricing'))).toBe(true);
		expect(isNewPage('popstate', at('/pricing'), at('/'))).toBe(true);
		expect(isNewPage('enter', null, at('/'))).toBe(false);
		expect(isNewPage('goto', at('/accounts/a/nodes'), at('/accounts/a/nodes#logs'))).toBe(false);
		expect(isNewPage('goto', at('/accounts/a/activate'), at('/accounts/a/activate?code=X'))).toBe(false);
		expect(isNewPage('goto', at('/'), null)).toBe(false);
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
