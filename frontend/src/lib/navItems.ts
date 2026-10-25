export type NavId = 'overview' | 'bill' | 'nodes';

export interface NavItem {
	id: NavId;
	label: string;
	shortLabel: string;
	segment: string;
	accountBound: boolean;
	isActive: (path: string) => boolean;
}

const ROOT = /^\/accounts\/[^/]+/;

function under(segment: string, deep: boolean): (path: string) => boolean {
	const tail = segment ? `\\/${segment}` : '';
	const re = new RegExp(`${ROOT.source}${tail}${deep ? '(\\/|$)' : '\\/?$'}`);
	return (p) => re.test(p);
}

export const NAV_ITEMS: NavItem[] = [
	{ id: 'overview', label: 'Overview', shortLabel: 'Overview', segment: '', accountBound: true, isActive: (p) => under('', false)(p) || under('orders', true)(p) },
	{ id: 'bill', label: 'Bill', shortLabel: 'Bill', segment: 'bill', accountBound: true, isActive: under('bill', true) },
	{ id: 'nodes', label: 'Nodes', shortLabel: 'Nodes', segment: 'nodes', accountBound: true, isActive: under('nodes', true) }
];

export function accountHref(accountId: string, segment = ''): string {
	return `/accounts/${encodeURIComponent(accountId)}${segment ? `/${segment}` : ''}`;
}

export function accountIdOf(path: string): string | null {
	const m = path.match(/^\/accounts\/([^/]+)/);
	return m?.[1] && m[1] !== 'currentUser' ? decodeURIComponent(m[1]) : null;
}

const NAME_OF: Record<string, string> = {
	bill: 'Bill',
	nodes: 'Nodes',
	account: 'Account',
	activate: 'Approve an agent'
};

export function isHomePage(path: string): boolean {
	return /^\/accounts\/[^/]+(\/(bill|nodes|account|activate))?\/?$/.test(path);
}

export function homeTitleOf(path: string): string {
	const seg = path.match(/^\/accounts\/[^/]+\/([^/]+)/)?.[1];
	return seg ? (NAME_OF[seg] ?? 'Windlet') : 'Overview';
}

export interface Crumb {
	label: string;
	href: string;
}

export function breadcrumbOf(path: string): Crumb[] {
	const segments = path.split('/').filter(Boolean).map(decodeURIComponent);
	if (segments[0] !== 'accounts' || !segments[1]) return [];
	const home = accountHref(segments[1]);
	let href = home;
	const crumbs: Crumb[] = [];
	for (const [i, seg] of segments.slice(2).entries()) {
		href += `/${encodeURIComponent(seg)}`;
		const order = i === 1 && segments[2] === 'orders';
		if (seg === 'orders' && i === 0) crumbs.push({ label: 'Overview', href: home });
		else crumbs.push({ label: order ? `Order ${seg.slice(0, 8)}` : (NAME_OF[seg] ?? seg), href });
	}
	return crumbs;
}

export function backLinkOf(path: string): Crumb | null {
	const crumbs = breadcrumbOf(path);
	if (crumbs.length < 2) return null;
	return crumbs[crumbs.length - 2] ?? null;
}
