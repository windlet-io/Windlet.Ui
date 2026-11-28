import type { SessionState } from '#lib/state/session.svelte.js';

export type NavId = 'overview' | 'playground' | 'storage' | 'bill' | 'members' | 'nodes' | 'keys';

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

export const ACCOUNT_NAV: NavItem[] = [
	{ id: 'overview', label: 'Cards', shortLabel: 'Cards', segment: '', accountBound: true, isActive: (p) => under('', false)(p) || under('orders', true)(p) || under('host/nodes', true)(p) },
	{ id: 'playground', label: 'Playground', shortLabel: 'Play', segment: 'playground', accountBound: true, isActive: under('playground', true) },
	{ id: 'storage', label: 'Storage', shortLabel: 'Storage', segment: 'storage', accountBound: true, isActive: under('storage', true) },
	{ id: 'nodes', label: 'Nodes', shortLabel: 'Nodes', segment: 'host', accountBound: true, isActive: under('host', false) },
	{ id: 'keys', label: 'Node keys', shortLabel: 'Keys', segment: 'host/keys', accountBound: true, isActive: under('host/keys', true) }
];

export const MEMBERS_NAV: NavItem = { id: 'members', label: 'Members', shortLabel: 'Members', segment: 'members', accountBound: true, isActive: under('members', true) };

export function navItemsOf(workspace = false): NavItem[] {
	return workspace ? [...ACCOUNT_NAV, MEMBERS_NAV] : ACCOUNT_NAV;
}

export function movedToHost(path: string): string | null {
	const m = path.match(/^(\/accounts\/[^/]+)\/nodes(?:\/([^/]+))?\/?$/);
	if (!m) return null;
	return m[2] ? `${m[1]}/host/nodes/${m[2]}` : `${m[1]}/host`;
}

export function accountHref(accountId: string, segment = ''): string {
	return `/accounts/${encodeURIComponent(accountId)}${segment ? `/${segment}` : ''}`;
}

export function accountIdOf(path: string): string | null {
	const m = path.match(/^\/accounts\/([^/]+)/);
	return m?.[1] && m[1] !== 'currentUser' ? decodeURIComponent(m[1]) : null;
}

const NAME_OF: Record<string, string> = {
	bill: 'Bill',
	account: 'Account',
	activate: 'Approve an agent',
	playground: 'Playground',
	storage: 'Storage',
	members: 'Members',
	workspaces: 'Workspaces',
	host: 'Nodes',
	'host/keys': 'Node keys'
};

export function isHomePage(path: string): boolean {
	return /^\/accounts\/[^/]+(\/(bill|account|activate|playground|storage|members|workspaces|host|host\/keys))?\/?$/.test(path);
}

export function homeTitleOf(path: string): string {
	const rest = path.match(/^\/accounts\/[^/]+\/(.+?)\/?$/)?.[1];
	return rest ? (NAME_OF[rest] ?? 'Windlet') : 'Cards';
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
		if (i === 0 && seg === 'host' && segments[3] === 'nodes' && segments[4]) {
			crumbs.push({ label: 'Cards', href: home });
			continue;
		}
		if (i === 1 && segments[2] === 'host' && seg === 'nodes') continue;
		if (seg === 'orders' && i === 0) crumbs.push({ label: 'Cards', href: home });
		else crumbs.push({ label: order ? `Order ${seg.slice(0, 8)}` : (NAME_OF[seg] ?? seg), href });
	}
	return crumbs;
}

export function backLinkOf(path: string): Crumb | null {
	if (isHomePage(path)) return null;
	const crumbs = breadcrumbOf(path);
	if (crumbs.length < 2) return null;
	return crumbs[crumbs.length - 2] ?? null;
}

export const VISITOR_LINKS: readonly { href: string; label: string }[] = [
	{ href: '/docs', label: 'Docs' },
	{ href: '/security', label: 'Security' }
];

export function primaryNavOf(path: string, state: SessionState): 'account' | 'visitor' | 'none' {
	if (path.startsWith('/accounts/') || state === 'authenticated') return 'account';
	return state === 'anonymous' ? 'visitor' : 'none';
}
