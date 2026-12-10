import type { SessionState } from '#lib/state/session.svelte.js';

export type NavId = 'overview' | 'models' | 'storage' | 'bill' | 'members';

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
	{ id: 'overview', label: 'Cards', shortLabel: 'Cards', segment: '', accountBound: true, isActive: (p) => under('', false)(p) || under('orders', true)(p) || under('host', true)(p) || under('playground', true)(p) },
	{ id: 'models', label: 'Models', shortLabel: 'Models', segment: 'models', accountBound: true, isActive: under('models', true) },
	{ id: 'storage', label: 'Storage', shortLabel: 'Storage', segment: 'storage', accountBound: true, isActive: under('storage', true) }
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
	models: 'Models',
	members: 'Members',
	workspaces: 'Workspaces',
	host: 'All machines',
	keys: 'Bring a machine on'
};

export function isHomePage(path: string): boolean {
	return /^\/accounts\/[^/]+(\/(bill|account|activate|models|storage|members|workspaces))?\/?$/.test(path);
}

export function homeTitleOf(path: string): string {
	const rest = path.match(/^\/accounts\/[^/]+\/(.+?)\/?$/)?.[1];
	return rest ? (NAME_OF[rest] ?? 'Windlet') : 'Cards';
}

export interface Crumb {
	label: string;
	href: string;
}

const CAME_FROM = new Set(['storage']);

function cameFrom(path: string, from: string | null): string | null {
	return from && CAME_FROM.has(from) && !isHomePage(path) && accountIdOf(path) ? from : null;
}

export function isActiveIn(item: NavItem, path: string, from: string | null): boolean {
	const came = cameFrom(path, from);
	return came ? item.segment === came : item.isActive(path);
}

export function breadcrumbOf(path: string, from: string | null = null): Crumb[] {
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
		if (i === 0 && seg === 'host') crumbs.push({ label: 'Cards', href: home });
		if (i === 0 && seg === 'host' && segments[3] === 'keys') continue;
		if (seg === 'playground' && i === 0) crumbs.push({ label: 'Cards', href: home });
		if (seg === 'orders' && i === 0) crumbs.push({ label: 'Cards', href: home });
		else crumbs.push({ label: order ? `Order ${seg.slice(0, 8)}` : (NAME_OF[seg] ?? seg), href });
	}
	const came = cameFrom(path, from);
	if (came && crumbs[0]?.href === home) crumbs[0] = { label: NAME_OF[came] ?? came, href: accountHref(segments[1], came) };
	return crumbs;
}

export const VISITOR_LINKS: readonly { href: string; label: string }[] = [
	{ href: '/docs', label: 'Docs' },
	{ href: '/security', label: 'Security' }
];

export function primaryNavOf(path: string, state: SessionState): 'account' | 'visitor' | 'none' {
	if (path.startsWith('/accounts/') || state === 'authenticated') return 'account';
	return state === 'anonymous' ? 'visitor' : 'none';
}
