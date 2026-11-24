export const GTM_ID: string = (import.meta.env.VITE_GTM_ID ?? '').toString();

export const SIGNED_UP_KEY = 'windlet-signed-up';

type DataLayer = Record<string, unknown>[];

function dataLayer(): DataLayer {
	const w = window as unknown as { dataLayer?: DataLayer };
	w.dataLayer = w.dataLayer ?? [];
	return w.dataLayer;
}

export function trackEvent(event: string, params: Record<string, unknown> = {}): void {
	if (typeof window === 'undefined') return;
	dataLayer().push({ event, ...params });
}

export function gtmSnippet(id: string): string {
	return `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${id}');`;
}

export function isGtmId(id: string): boolean {
	return /^GTM-[A-Z0-9]{4,12}$/.test(id);
}

export const PAGE_VIEW_EVENT = 'windlet_page_view';

const KEPT_PARAMS = new Set(['slug']);
const ROUTE_PARAM = /\[\[?(?:\.\.\.)?(\w+)(?:=\w+)?\]\]?/g;
const ROUTE_GROUP = /\/\([^)]*\)/g;

export interface PageRoute {
	id: string | null;
	status: number;
	params: Record<string, string>;
	url: { origin: string; searchParams: Iterable<[string, string]> };
}

export interface PageView {
	page_location: string;
	page_title: string;
	page_referrer?: string;
}

export function pagePath(route: PageRoute): string {
	if (route.id === null || route.status === 404) return '/not-found';
	if (route.status >= 400) return '/error';
	const path =
		route.id
			.replace(ROUTE_GROUP, '')
			.replace(ROUTE_PARAM, (_, name: string) =>
				KEPT_PARAMS.has(name) && route.params[name] ? encodeURIComponent(route.params[name]) : `[${name}]`
			) || '/';
	const campaign = new URLSearchParams([...route.url.searchParams].filter(([key]) => key.startsWith('utm_'))).toString();
	return campaign ? `${path}?${campaign}` : path;
}

export function referrerOf(raw: string): string | undefined {
	try {
		const url = new URL(raw);
		return url.protocol === 'https:' || url.protocol === 'http:' ? `${url.origin}/` : undefined;
	} catch {
		return undefined;
	}
}

export function pageView(route: PageRoute, title: string, referrer = ''): PageView {
	const path = pagePath(route);
	const named = route.id?.startsWith('/accounts') ?? false;
	const from = referrerOf(referrer);
	return { page_location: `${route.url.origin}${path}`, page_title: named ? path : title, ...(from ? { page_referrer: from } : {}) };
}

export function primePageView(route: PageRoute, title: string, referrer = ''): void {
	if (typeof window === 'undefined') return;
	dataLayer().push({ ...pageView(route, title, referrer) });
}

export function reportPageView(route: PageRoute, title: string, consented: boolean, referrer = ''): boolean {
	if (!consented) return false;
	trackEvent(PAGE_VIEW_EVENT, { ...pageView(route, title, referrer) });
	return true;
}

let leftPage = '';

export function noteNavigation(from: { href: string } | null | undefined): void {
	if (from) leftPage = from.href;
}

export function referrerFor(entry: string): string {
	return leftPage || entry;
}

export function forgetNavigation(): void {
	leftPage = '';
}

export function startTags(route: PageRoute, title: string, referrer: string, load: () => void): void {
	primePageView(route, title, referrer);
	load();
	reportPageView(route, title, true, referrer);
}

export function isNewPage(type: string, from: { pathname: string } | null | undefined, to: { pathname: string } | null | undefined): boolean {
	return type !== 'enter' && !!to && from?.pathname !== to.pathname;
}

export interface FlowState {
	flowName?: string;
	name?: string;
}

export function isSignUp(state: FlowState | undefined): boolean {
	return state?.flowName === 'registration' && state.name === 'success';
}

export function markSignedUp(): void {
	try {
		sessionStorage.setItem(SIGNED_UP_KEY, '1');
	} catch {
		return;
	}
}

export function signedUpMarked(): boolean {
	try {
		return sessionStorage.getItem(SIGNED_UP_KEY) === '1';
	} catch {
		return false;
	}
}

export interface SignUpFlow {
	acting: (state: FlowState | undefined) => void;
	seen: (state: FlowState | undefined) => void;
	sessionCreated: () => void;
}

export function signUpFlow(mark: () => void = markSignedUp): SignUpFlow {
	let registering = false;
	let inFlight = false;
	return {
		acting: (state) => {
			if (state?.flowName) registering = state.flowName === 'registration';
			inFlight = true;
		},
		seen: (state) => {
			if (state?.flowName) registering = state.flowName === 'registration';
			inFlight = false;
			if (isSignUp(state)) mark();
		},
		sessionCreated: () => {
			if (registering && inFlight) mark();
		}
	};
}

export const SIGN_UP_LANDINGS = ['/accounts', '/activate'];
export const SIGN_UP_WAIT_MS = 3000;

export function reportSignUp(email: string, consented: boolean, sent?: () => void): boolean {
	if (!signedUpMarked()) return false;
	try {
		sessionStorage.removeItem(SIGNED_UP_KEY);
	} catch {
		return false;
	}
	if (!consented) return false;
	const address = email.trim().toLowerCase();
	const params = address ? { user_data: { email: address } } : {};
	trackEvent('sign_up', sent ? { ...params, eventCallback: sent, eventTimeout: SIGN_UP_WAIT_MS } : params);
	return true;
}

export function layoutReportsSignUp(routeId: string | null): boolean {
	return routeId !== null && !SIGN_UP_LANDINGS.some((landing) => routeId === landing || routeId.startsWith(`${landing}/`));
}

export async function moveAfterSignUp(
	email: string,
	consented: boolean,
	shown: () => boolean,
	move: () => Promise<unknown>,
	report: (email: string, consented: boolean) => Promise<void> = signUpReported
): Promise<boolean> {
	if (signedUpMarked()) await report(email, consented);
	if (!shown()) return false;
	await move();
	return true;
}

export interface SignUpLanding {
	leave: () => void;
	move: (email: string, consented: boolean, go: () => Promise<unknown>) => Promise<boolean>;
}

export function signUpLanding(report: (email: string, consented: boolean) => Promise<void> = signUpReported): SignUpLanding {
	let left = false;
	let moving = false;
	return {
		leave: () => {
			left = true;
		},
		move: async (email, consented, go) => {
			if (left || moving) return false;
			moving = true;
			try {
				return await moveAfterSignUp(email, consented, () => !left, go, report);
			} finally {
				moving = false;
			}
		}
	};
}

export function signUpReported(email: string, consented: boolean, wait = SIGN_UP_WAIT_MS, tagsLoad = isGtmId(GTM_ID)): Promise<void> {
	return new Promise((resolve) => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let settled = false;
		const settle = () => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			resolve();
		};
		if (!tagsLoad) {
			reportSignUp(email, consented);
			return settle();
		}
		if (!reportSignUp(email, consented, settle)) return settle();
		timer = setTimeout(settle, wait);
	});
}
