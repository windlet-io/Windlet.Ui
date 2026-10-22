export type NavId = 'host' | 'client' | 'account';

export interface NavItem {
	id: NavId;
	label: string;
	shortLabel: string;
	segment: string;
	accountBound: boolean;
	isActive: (path: string) => boolean;
}

export const NAV_ITEMS: NavItem[] = [
	{
		id: 'host',
		label: 'Host',
		shortLabel: 'Host',
		segment: 'host',
		accountBound: true,
		isActive: (p) => /^\/tenants\/[^/]+\/host(\/|$)/.test(p)
	},
	{
		id: 'client',
		label: 'Client',
		shortLabel: 'Client',
		segment: 'client/offers',
		accountBound: true,
		isActive: (p) => /^\/tenants\/[^/]+\/client(\/|$)/.test(p)
	},
	{
		id: 'account',
		label: 'Account',
		shortLabel: 'Account',
		segment: 'account',
		accountBound: true,
		isActive: (p) => /^\/tenants\/[^/]+\/account\/?$/.test(p)
	}
];

export interface SurfacePill {
	label: string;
	segment: string;
}

export const SURFACE_PILLS: Record<'host' | 'client', SurfacePill[]> = {
	host: [
		{ label: 'Overview', segment: 'host' },
		{ label: 'Earnings', segment: 'host/earnings' },
		{ label: 'History', segment: 'host/history' }
	],
	client: [
		{ label: 'Offers', segment: 'client/offers' },
		{ label: 'Orders', segment: 'client/orders' },
		{ label: 'Spend', segment: 'client/spend' }
	]
};

export function surfaceOf(path: string): 'host' | 'client' | null {
	const m = path.match(/^\/tenants\/[^/]+\/(host|client)(\/|$)/);
	return m ? (m[1] as 'host' | 'client') : null;
}

export function isHomeSurface(path: string): boolean {
	return /^\/tenants\/[^/]+\/(host|client\/offers|account)\/?$/.test(path);
}

export function homeTitleOf(path: string): string {
	return NAV_ITEMS.find((i) => i.isActive(path))?.label ?? 'Windlet';
}

const NAME_OF: Record<string, string> = {
	host: 'Host',
	client: 'Client',
	earnings: 'Earnings',
	history: 'History',
	offers: 'Offers',
	orders: 'Orders',
	spend: 'Spend',
	account: 'Account'
};

const HREF_OF: Record<string, string> = { client: 'client/offers' };

export interface Crumb {
	label: string;
	href: string;
}

export function breadcrumbOf(path: string): Crumb[] {
	const segments = path.split('/').filter(Boolean).map(decodeURIComponent);
	if (segments[0] !== 'tenants' || !segments[1]) return [];
	const root = `/tenants/${encodeURIComponent(segments[1])}`;
	const crumbs: Crumb[] = [];
	let href = root;
	for (const seg of segments.slice(2)) {
		href += `/${encodeURIComponent(seg)}`;
		if (seg === 'machines') continue;
		if (seg === 'offers' && crumbs.length === 1) continue;
		crumbs.push({ label: NAME_OF[seg] ?? seg, href: HREF_OF[seg] ? `${root}/${HREF_OF[seg]}` : href });
	}
	return crumbs;
}

export function backLinkOf(path: string): Crumb | null {
	const crumbs = breadcrumbOf(path);
	if (crumbs.length < 2) return null;
	return crumbs[crumbs.length - 2] ?? null;
}
