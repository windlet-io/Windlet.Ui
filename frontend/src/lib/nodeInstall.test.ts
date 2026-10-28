import { describe, expect, it } from 'vitest';
import { NODE_INSTALL_COMMAND, NODE_INSTALL_URL, nodeEnvFile } from './nodeInstall';
import { NODE_REGISTERED } from './server/testAnswers';

describe('the node install steps', () => {
	it("install the published release from its one place, as root", () => {
		expect(NODE_INSTALL_COMMAND).toBe(`curl -fsSL ${NODE_INSTALL_URL} | sudo sh`);
		expect(NODE_INSTALL_URL).toMatch(/^https:\/\/.+\/install\.sh$/);
	});

	it("fill the node's env file from the answer that registered it: the platform's origin, the account, the node, its key", () => {
		expect(nodeEnvFile(NODE_REGISTERED.answer)).toBe(
			[
				'WINDLET_URL=http://localhost:5180',
				'WINDLET_ACCOUNT=00000000-0000-4000-8000-000000000001',
				'WINDLET_NODE=lab-a',
				'WINDLET_NODE_KEY=fake-node-key-not-a-secret',
				'WINDLET_DATA=/var/lib/windlet-node'
			].join('\n')
		);
	});

	it('take the platform from the endpoint the answer names, not from the page', () => {
		const prod = { ...NODE_REGISTERED.answer, endpoint: 'https://windlet.io/api/best/tenants/acct-1', tenant_id: 'acct-1' };
		expect(nodeEnvFile(prod).split('\n').slice(0, 2)).toEqual(['WINDLET_URL=https://windlet.io', 'WINDLET_ACCOUNT=acct-1']);
	});
});
