import { describe, expect, it } from 'vitest';
import { accountIdOf, ACCOUNT_NAV, breadcrumbOf, isActiveIn, homeTitleOf, isHomePage, movedToHost, navItemsOf, primaryNavOf, VISITOR_LINKS } from './navItems';

const A = '/accounts/00000000-0000-4000-8000-000000000001';

describe('navigation', () => {
	it('lists one space: the cards with everything under them, the models (Windlet.Ui#276), the storage, and the members in a workspace (Windlet.Ui#233)', () => {
		expect(ACCOUNT_NAV.map((i) => [i.label, i.segment])).toEqual([
			['Cards', ''],
			['Models', 'models'],
			['Storage', 'storage']
		]);
		expect(navItemsOf()).toBe(ACCOUNT_NAV);
		expect(navItemsOf(true).map((i) => i.id)).toEqual(['overview', 'models', 'storage', 'members']);
		expect(navItemsOf().filter((i) => i.isActive('/accounts/a/models')).map((i) => i.id)).toEqual(['models']);
	});

	it("keeps every phone tab's label to the width of 'Members', so every tab in a workspace fits at 375 px uncut", () => {
		expect(navItemsOf(true).map((i) => i.shortLabel)).toEqual(['Cards', 'Models', 'Storage', 'Members']);
		for (const item of navItemsOf(true)) expect(item.shortLabel.length).toBeLessThanOrEqual('Members'.length);
	});

	it("marks one entry active: Cards on its own path, an order's, a machine's, every machine's list, Bring a machine on and the Playground", () => {
		const active = (p: string) => navItemsOf().filter((i) => i.isActive(p)).map((i) => i.id);
		expect(active(A)).toEqual(['overview']);
		expect(active(`${A}/`)).toEqual(['overview']);
		expect(active(`${A}/account`)).toEqual([]);
		expect(active(`${A}/host`)).toEqual(['overview']);
		expect(active(`${A}/host/nodes/node-a1`)).toEqual(['overview']);
		expect(active(`${A}/host/keys`)).toEqual(['overview']);
		expect(active(`${A}/playground`)).toEqual(['overview']);
		expect(active(`${A}/storage`)).toEqual(['storage']);
	});

	it('sends the old node pages to the host space', () => {
		expect(movedToHost(`${A}/nodes`)).toBe(`${A}/host`);
		expect(movedToHost(`${A}/nodes/`)).toBe(`${A}/host`);
		expect(movedToHost(`${A}/nodes/node-a1`)).toBe(`${A}/host/nodes/node-a1`);
		expect(movedToHost(`${A}/bill`)).toBeNull();
		expect(movedToHost(`${A}/nodes/node-a1/x`)).toBeNull();
	});

	it('knows the home pages and their titles', () => {
		expect(isHomePage(A)).toBe(true);
		expect(isHomePage(`${A}/bill`)).toBe(true);
		expect(isHomePage(`${A}/account`)).toBe(true);
		expect(isHomePage(`${A}/host`)).toBe(false);
		expect(isHomePage(`${A}/host/keys`)).toBe(false);
		expect(isHomePage(`${A}/host/nodes/node-a1`)).toBe(false);
		expect(homeTitleOf(A)).toBe('Cards');
		expect(homeTitleOf(`${A}/bill`)).toBe('Bill');
		expect(isHomePage(`${A}/storage`)).toBe(true);
		expect(homeTitleOf(`${A}/storage`)).toBe('Storage');
		expect(isHomePage(`${A}/orders`)).toBe(false);
		expect(isHomePage(`${A}/workloads`)).toBe(false);
	});

	it("titles the account's activation page as a home page, under no entry", () => {
		expect(isHomePage(`${A}/activate`)).toBe(true);
		expect(homeTitleOf(`${A}/activate`)).toBe('Approve an agent');
		expect(ACCOUNT_NAV.filter((i) => i.isActive(`${A}/activate`))).toEqual([]);
	});

	it("builds crumbs without the account id, a machine's page under Cards (Windlet.Ui#233)", () => {
		expect(breadcrumbOf(`${A}/host/nodes/node-a1`)).toEqual([
			{ label: 'Cards', href: A },
			{ label: 'node-a1', href: `${A}/host/nodes/node-a1` }
		]);
	});

	it('puts every machine and Bring a machine on under Cards, off the rail, at the links they always had (Windlet.Ui#233)', () => {
		expect(breadcrumbOf(`${A}/host`)).toEqual([
			{ label: 'Cards', href: A },
			{ label: 'All machines', href: `${A}/host` }
		]);
		expect(breadcrumbOf(`${A}/host/keys`)).toEqual([
			{ label: 'Cards', href: A },
			{ label: 'Bring a machine on', href: `${A}/host/keys` }
		]);
		expect(movedToHost(`${A}/nodes`)).toBe(`${A}/host`);
	});

	it('puts the Playground under Cards, off the rail (Windlet.Ui#233)', () => {
		expect(isHomePage(`${A}/playground`)).toBe(false);
		expect(breadcrumbOf(`${A}/playground`)).toEqual([
			{ label: 'Cards', href: A },
			{ label: 'Playground', href: `${A}/playground` }
		]);
		expect(ACCOUNT_NAV.map((i) => i.segment)).not.toContain('playground');
	});

	it("puts an order's page under Cards, named by its short id", () => {
		const order = `${A}/orders/5d765399-d92b-4ade-8626-c27a56e7424e`;
		expect(isHomePage(order)).toBe(false);
		expect(breadcrumbOf(order)).toEqual([
			{ label: 'Cards', href: A },
			{ label: 'Order 5d765399', href: order }
		]);
		expect(navItemsOf().filter((i) => i.isActive(order)).map((i) => i.id)).toEqual(['overview']);
	});

	it("starts an order's trail where the person came from, Storage when its link says so, and Cards otherwise (Windlet.Ui#244)", () => {
		const order = `${A}/orders/5d765399-d92b-4ade-8626-c27a56e7424e`;
		expect(breadcrumbOf(order, 'storage')).toEqual([
			{ label: 'Storage', href: `${A}/storage` },
			{ label: 'Order 5d765399', href: order }
		]);
		expect(breadcrumbOf(order, null)[0]).toEqual({ label: 'Cards', href: A });
		expect(breadcrumbOf(order, 'host')[0]).toEqual({ label: 'Cards', href: A });
		expect(breadcrumbOf(order, 'https://elsewhere.example')[0]).toEqual({ label: 'Cards', href: A });
		expect(breadcrumbOf(order, 'members')[0]).toEqual({ label: 'Cards', href: A });
	});

	it('lights the entry the trail starts at, Storage for an order opened from Storage, and Cards for the same order otherwise (Windlet.Ui#244)', () => {
		const order = `${A}/orders/5d765399-d92b-4ade-8626-c27a56e7424e`;
		const lit = (p: string, from: string | null) => navItemsOf(true).filter((i) => isActiveIn(i, p, from)).map((i) => i.id);
		expect(lit(order, 'storage')).toEqual(['storage']);
		expect(lit(order, null)).toEqual(['overview']);
		expect(lit(order, 'members')).toEqual(['overview']);
		expect(lit(`${A}/storage`, 'storage')).toEqual(['storage']);
		expect(lit(A, 'storage')).toEqual(['overview']);
	});

	it('reads nothing into an account id that happens to be a word of the paths', () => {
		expect(breadcrumbOf('/accounts/orders/host/nodes/node-a1')).toEqual([
			{ label: 'Cards', href: '/accounts/orders' },
			{ label: 'node-a1', href: '/accounts/orders/host/nodes/node-a1' }
		]);
	});

	it('reads the account id from a path, never from the session route', () => {
		expect(accountIdOf(`${A}/bill`)).toBe('00000000-0000-4000-8000-000000000001');
		expect(accountIdOf('/accounts/currentUser')).toBeNull();
		expect(accountIdOf('/')).toBeNull();
	});
});

describe("a visitor's header (Windlet.Ui#226)", () => {
	it('offers Docs and Security to whoever is signed out on a public page', () => {
		expect(VISITOR_LINKS.map((l) => l.href)).toEqual(['/docs', '/security']);
		expect(primaryNavOf('/', 'anonymous')).toBe('visitor');
		expect(primaryNavOf('/docs/connect-a-machine', 'anonymous')).toBe('visitor');
	});

	it("keeps the account's tabs for a signed-in person and on an account's page", () => {
		expect(primaryNavOf('/', 'authenticated')).toBe('account');
		expect(primaryNavOf('/accounts/a1/playground', 'anonymous')).toBe('account');
		expect(primaryNavOf('/accounts/a1/playground', 'pending')).toBe('account');
	});

	it('offers neither on a public page while the session is still being read, so a signed-in person is never offered Sign in', () => {
		expect(primaryNavOf('/', 'pending')).toBe('none');
		expect(primaryNavOf('/docs', 'pending')).toBe('none');
	});
});
