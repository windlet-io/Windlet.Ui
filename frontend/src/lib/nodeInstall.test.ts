import { describe, expect, it } from 'vitest';
import { NODE_ENV_EDIT, NODE_INSTALL_COMMAND, NODE_INSTALL_URL, NODE_LOG, NODE_START, needLabel, nodeEnvFile } from './nodeInstall';
import { NODE_REGISTERED } from './server/testAnswers';

describe('the node install steps', () => {
	it('install the published release with the installer Windlet.Node publishes, as root, and run it as its service', () => {
		expect(NODE_INSTALL_URL).toBe('https://erske.upcloudobjects.com/windlet-releases/windlet-node/install.sh');
		expect(NODE_INSTALL_COMMAND).toBe('curl -fsSL https://erske.upcloudobjects.com/windlet-releases/windlet-node/install.sh | sudo sh');
		expect(NODE_ENV_EDIT).toBe('sudoedit /etc/windlet-node/env');
		expect(NODE_START).toBe('sudo systemctl restart windlet-node');
		expect(NODE_LOG).toBe('journalctl -u windlet-node -n 20');
	});

	it("fill the node's env file from the answer that registered it: the platform's origin, the account, the node, its key, and the service's data", () => {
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

	it('take the platform from the endpoint the answer names', () => {
		const prod = { ...NODE_REGISTERED.answer, endpoint: 'https://windlet.io/api/best/tenants/acct-1', tenant_id: 'acct-1' };
		expect(nodeEnvFile(prod)?.split('\n').slice(0, 2)).toEqual(['WINDLET_URL=https://windlet.io', 'WINDLET_ACCOUNT=acct-1']);
	});

	it('give no settings, rather than wrong ones, for an answer that does not name an absolute endpoint, the account or the node', () => {
		const a = NODE_REGISTERED.answer;
		expect(nodeEnvFile({ ...a, endpoint: '/api/best/tenants/acct-1' })).toBeNull();
		expect(nodeEnvFile({ ...a, endpoint: 'ftp://windlet.io/x' })).toBeNull();
		expect(nodeEnvFile({ ...a, endpoint: undefined as unknown as string })).toBeNull();
		expect(nodeEnvFile({ ...a, tenant_id: '' })).toBeNull();
		expect(nodeEnvFile({ ...a, node: '' })).toBeNull();
	});
});

describe('what onboard-node says a machine needs', () => {
	it('names an offer by its model and the own cards entry, which has none, in words', () => {
		expect(needLabel({ offer: 'a100-80gb', model: 'NVIDIA A100 80GB', disk_gib: 280, memory_gib: 56 })).toBe('NVIDIA A100 80GB');
		expect(needLabel({ offer: 'own', model: null, disk_gib: 125, memory_gib: 8 })).toBe('Any of your own cards, ordered by model');
	});
});
