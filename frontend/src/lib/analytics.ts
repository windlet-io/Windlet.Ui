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

export function reportSignUp(email: string, consented: boolean): boolean {
	if (!signedUpMarked()) return false;
	try {
		sessionStorage.removeItem(SIGNED_UP_KEY);
	} catch {
		return false;
	}
	if (!consented) return false;
	const address = email.trim().toLowerCase();
	trackEvent('sign_up', address ? { user_data: { email: address } } : {});
	return true;
}
