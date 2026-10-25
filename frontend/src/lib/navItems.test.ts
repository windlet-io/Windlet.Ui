import { describe, expect, it } from 'vitest';
import { accountIdOf, backLinkOf, breadcrumbOf, homeTitleOf, isHomePage, NAV_ITEMS } from './navItems';

const A = '/accounts/00000000-0000-4000-8000-000000000001';

describe('navigation', () => {
	it('lists the authenticated space in three entries, the orders on the overview', () => {
		expect(NAV_ITEMS.map((i) => i.label)).toEqual(['Overview', 'Bill', 'Nodes']);
	});

	it('marks one entry active, the overview only on its own path', () => {
		const active = (p: string) => NAV_ITEMS.filter((i) => i.isActive(p)).map((i) => i.id);
		expect(active(A)).toEqual(['overview']);
		expect(active(`${A}/`)).toEqual(['overview']);
		expect(active(`${A}/nodes/node-a1`)).toEqual(['nodes']);
		expect(active(`${A}/account`)).toEqual([]);
	});

	it('knows the home pages and their titles', () => {
		expect(isHomePage(A)).toBe(true);
		expect(isHomePage(`${A}/bill`)).toBe(true);
		expect(isHomePage(`${A}/account`)).toBe(true);
		expect(isHomePage(`${A}/nodes/node-a1`)).toBe(false);
		expect(homeTitleOf(A)).toBe('Overview');
		expect(homeTitleOf(`${A}/bill`)).toBe('Bill');
		expect(isHomePage(`${A}/orders`)).toBe(false);
		expect(isHomePage(`${A}/workloads`)).toBe(false);
	});

	it("titles the account's activation page as a home page, under no entry", () => {
		expect(isHomePage(`${A}/activate`)).toBe(true);
		expect(homeTitleOf(`${A}/activate`)).toBe('Approve an agent');
		expect(NAV_ITEMS.filter((i) => i.isActive(`${A}/activate`))).toEqual([]);
	});

	it('builds crumbs without the account id', () => {
		expect(breadcrumbOf(`${A}/nodes/node-a1`)).toEqual([
			{ label: 'Nodes', href: `${A}/nodes` },
			{ label: 'node-a1', href: `${A}/nodes/node-a1` }
		]);
		expect(backLinkOf(`${A}/nodes/node-a1`)).toEqual({ label: 'Nodes', href: `${A}/nodes` });
		expect(backLinkOf(`${A}/nodes`)).toBeNull();
	});

	it("puts an order's page under the overview, named by its short id", () => {
		const order = `${A}/orders/5d765399-d92b-4ade-8626-c27a56e7424e`;
		expect(isHomePage(order)).toBe(false);
		expect(breadcrumbOf(order)).toEqual([
			{ label: 'Overview', href: A },
			{ label: 'Order 5d765399', href: order }
		]);
		expect(backLinkOf(order)).toEqual({ label: 'Overview', href: A });
		expect(NAV_ITEMS.filter((i) => i.isActive(order)).map((i) => i.id)).toEqual(['overview']);
	});

	it('reads nothing into an account id that happens to be a word of the paths', () => {
		expect(breadcrumbOf('/accounts/orders/nodes/node-a1')).toEqual([
			{ label: 'Nodes', href: '/accounts/orders/nodes' },
			{ label: 'node-a1', href: '/accounts/orders/nodes/node-a1' }
		]);
	});

	it('reads the account id from a path, never from the session route', () => {
		expect(accountIdOf(`${A}/bill`)).toBe('00000000-0000-4000-8000-000000000001');
		expect(accountIdOf('/accounts/currentUser')).toBeNull();
		expect(accountIdOf('/')).toBeNull();
	});
});
