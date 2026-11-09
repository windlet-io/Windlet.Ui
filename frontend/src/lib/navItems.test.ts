import { describe, expect, it } from 'vitest';
import { accountIdOf, backLinkOf, breadcrumbOf, HOST_NAV, homeTitleOf, isHomePage, isHostSpace, movedToHost, navItemsOf, RENT_NAV, spaceSwitchOf } from './navItems';

const A = '/accounts/00000000-0000-4000-8000-000000000001';

describe('navigation', () => {
	it("lists renting in two entries, the orders on the overview, and never a node", () => {
		expect(RENT_NAV.map((i) => i.label)).toEqual(['Overview', 'Bill']);
		expect(navItemsOf(A)).toBe(RENT_NAV);
		expect(navItemsOf(`${A}/bill`)).toBe(RENT_NAV);
		expect(navItemsOf(`${A}/account`)).toBe(RENT_NAV);
		expect(navItemsOf(A, true).map((i) => i.id)).toEqual([...RENT_NAV.map((i) => i.id), 'members']);
		expect(navItemsOf(`${A}/host`, true)).toBe(HOST_NAV);
	});

	it('lists hosting in a space of its own, its nodes and their keys', () => {
		expect(HOST_NAV.map((i) => [i.label, i.segment])).toEqual([
			['Nodes', 'host'],
			['Node keys', 'host/keys']
		]);
		expect(navItemsOf(`${A}/host`)).toBe(HOST_NAV);
		expect(navItemsOf(`${A}/host/keys`)).toBe(HOST_NAV);
		expect(navItemsOf(`${A}/host/nodes/node-a1`)).toBe(HOST_NAV);
		expect(isHostSpace(`${A}/hosting`)).toBe(false);
		expect(isHostSpace(`/accounts/host/bill`)).toBe(false);
	});

	it('marks one entry active, the overview only on its own path', () => {
		const active = (p: string) => navItemsOf(p).filter((i) => i.isActive(p)).map((i) => i.id);
		expect(active(A)).toEqual(['overview']);
		expect(active(`${A}/`)).toEqual(['overview']);
		expect(active(`${A}/account`)).toEqual([]);
		expect(active(`${A}/host`)).toEqual(['nodes']);
		expect(active(`${A}/host/nodes/node-a1`)).toEqual(['nodes']);
		expect(active(`${A}/host/keys`)).toEqual(['keys']);
	});

	it('switches to hosting from anywhere outside the host space, and back to renting from inside it', () => {
		const id = '00000000-0000-4000-8000-000000000001';
		expect(spaceSwitchOf(A, id)).toEqual({ label: 'Switch to hosting', href: `${A}/host` });
		expect(spaceSwitchOf(`${A}/bill`, id)).toEqual({ label: 'Switch to hosting', href: `${A}/host` });
		expect(spaceSwitchOf('/', id)).toEqual({ label: 'Switch to hosting', href: `${A}/host` });
		expect(spaceSwitchOf(`${A}/host/keys`, id)).toEqual({ label: 'Switch to renting', href: A });
		expect(spaceSwitchOf(`${A}/host/nodes/node-a1`, id)).toEqual({ label: 'Switch to renting', href: A });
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
		expect(isHomePage(`${A}/host`)).toBe(true);
		expect(isHomePage(`${A}/host/keys`)).toBe(true);
		expect(isHomePage(`${A}/host/nodes/node-a1`)).toBe(false);
		expect(homeTitleOf(A)).toBe('Overview');
		expect(homeTitleOf(`${A}/bill`)).toBe('Bill');
		expect(homeTitleOf(`${A}/host`)).toBe('Nodes');
		expect(homeTitleOf(`${A}/host/keys/`)).toBe('Node keys');
		expect(isHomePage(`${A}/orders`)).toBe(false);
		expect(isHomePage(`${A}/workloads`)).toBe(false);
	});

	it("titles the account's activation page as a home page, under no entry", () => {
		expect(isHomePage(`${A}/activate`)).toBe(true);
		expect(homeTitleOf(`${A}/activate`)).toBe('Approve an agent');
		expect(RENT_NAV.filter((i) => i.isActive(`${A}/activate`))).toEqual([]);
	});

	it('builds crumbs without the account id', () => {
		expect(breadcrumbOf(`${A}/host/nodes/node-a1`)).toEqual([
			{ label: 'Nodes', href: `${A}/host` },
			{ label: 'node-a1', href: `${A}/host/nodes/node-a1` }
		]);
		expect(backLinkOf(`${A}/host/nodes/node-a1`)).toEqual({ label: 'Nodes', href: `${A}/host` });
		expect(backLinkOf(`${A}/host`)).toBeNull();
		expect(backLinkOf(`${A}/host/keys`)).toBeNull();
	});

	it("puts an order's page under the overview, named by its short id", () => {
		const order = `${A}/orders/5d765399-d92b-4ade-8626-c27a56e7424e`;
		expect(isHomePage(order)).toBe(false);
		expect(breadcrumbOf(order)).toEqual([
			{ label: 'Overview', href: A },
			{ label: 'Order 5d765399', href: order }
		]);
		expect(backLinkOf(order)).toEqual({ label: 'Overview', href: A });
		expect(navItemsOf(order).filter((i) => i.isActive(order)).map((i) => i.id)).toEqual(['overview']);
	});

	it('reads nothing into an account id that happens to be a word of the paths', () => {
		expect(breadcrumbOf('/accounts/orders/host/nodes/node-a1')).toEqual([
			{ label: 'Nodes', href: '/accounts/orders/host' },
			{ label: 'node-a1', href: '/accounts/orders/host/nodes/node-a1' }
		]);
	});

	it('reads the account id from a path, never from the session route', () => {
		expect(accountIdOf(`${A}/bill`)).toBe('00000000-0000-4000-8000-000000000001');
		expect(accountIdOf('/accounts/currentUser')).toBeNull();
		expect(accountIdOf('/')).toBeNull();
	});
});
