import { describe, expect, it } from 'vitest';
import { withPublicOrigin } from './publicOrigin';

const INTERNAL = 'http://windlet-api.windlet.svc.cluster.local:8080';
const PUBLIC = 'https://windlet.io';

describe('withPublicOrigin', () => {
	it("turns every URL under the API's own origin into the public one, at any depth, and leaves the rest as it is", () => {
		const answer = {
			access_token: 'fake-key',
			endpoint: `${INTERNAL}/api/best/tenants/a`,
			manifest: `${INTERNAL}/.well-known/best/a`,
			http: { header: 'X-Api-Key: <access_token>', commands: `${INTERNAL}/api/best/tenants/a/commands` },
			links: [INTERNAL, `${INTERNAL}x/not-under-it`, 'https://elsewhere.example/'],
			count: 2
		};
		expect(withPublicOrigin(answer, INTERNAL, PUBLIC)).toEqual({
			access_token: 'fake-key',
			endpoint: `${PUBLIC}/api/best/tenants/a`,
			manifest: `${PUBLIC}/.well-known/best/a`,
			http: { header: 'X-Api-Key: <access_token>', commands: `${PUBLIC}/api/best/tenants/a/commands` },
			links: [PUBLIC, `${INTERNAL}x/not-under-it`, 'https://elsewhere.example/'],
			count: 2
		});
	});

	it('changes nothing when the API answers on the public origin already, or either origin is not known', () => {
		const answer = { endpoint: `${PUBLIC}/api/best/tenants/a` };
		expect(withPublicOrigin(answer, PUBLIC, PUBLIC)).toBe(answer);
		expect(withPublicOrigin(answer, '', PUBLIC)).toBe(answer);
		expect(withPublicOrigin(answer, INTERNAL, '')).toBe(answer);
	});
});
