import { describe, expect, it } from 'vitest';
import { backLinkOf, breadcrumbOf, isHomeSurface, surfaceOf } from './navItems';

const T = '/tenants/00000000-0000-4000-8000-000000000001';

describe('navigation', () => {
	it('knows the home surfaces', () => {
		expect(isHomeSurface(`${T}/host`)).toBe(true);
		expect(isHomeSurface(`${T}/client/offers`)).toBe(true);
		expect(isHomeSurface(`${T}/account`)).toBe(true);
		expect(isHomeSurface(`${T}/host/earnings`)).toBe(false);
	});

	it('builds crumbs without the tenant id or the machines group', () => {
		expect(breadcrumbOf(`${T}/host/machines/host-a1`)).toEqual([
			{ label: 'Host', href: `${T}/host` },
			{ label: 'host-a1', href: `${T}/host/machines/host-a1` }
		]);
		expect(breadcrumbOf(`${T}/client/orders`)).toEqual([
			{ label: 'Client', href: `${T}/client/offers` },
			{ label: 'Orders', href: `${T}/client/orders` }
		]);
		expect(backLinkOf(`${T}/host/earnings`)).toEqual({ label: 'Host', href: `${T}/host` });
		expect(backLinkOf(`${T}/host`)).toBeNull();
	});

	it('names the surface a path is on', () => {
		expect(surfaceOf(`${T}/host/history`)).toBe('host');
		expect(surfaceOf(`${T}/client/spend`)).toBe('client');
		expect(surfaceOf(`${T}/account`)).toBeNull();
	});
});
