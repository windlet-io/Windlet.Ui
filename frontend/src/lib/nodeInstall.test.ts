import { describe, expect, it } from 'vitest';
import { NODE_ENV_EDIT, NODE_INSTALL_COMMAND, NODE_INSTALL_URL, NODE_LOG, NODE_START, OLD_NODE_CARRY, OLD_NODE_HELPER, OLD_NODE_MOVE, OLD_NODE_STOP, needLabel, nodeEnvFile } from './nodeInstall';
import { NODE_REGISTERED } from './server/testAnswers';

describe('the node install steps', () => {
	it("install best-peer member from best-peer's latest release with the installer it publishes, as root, and run it as its service", () => {
		expect(NODE_INSTALL_URL).toBe('https://github.com/behavioralstate/best-peer/releases/latest/download/install-member.sh');
		expect(NODE_INSTALL_COMMAND).toBe('curl -fsSL https://github.com/behavioralstate/best-peer/releases/latest/download/install-member.sh | sudo sh');
		expect(NODE_ENV_EDIT).toBe('sudoedit /etc/best-peer-member/env');
		expect(NODE_START).toBe('sudo systemctl restart best-peer-member');
		expect(NODE_LOG).toBe('journalctl -u best-peer-member -n 20');
		expect(OLD_NODE_STOP).toBe('sudo systemctl disable --now windlet-node; sudo systemctl disable --now windlet-node-upgrade.path 2>/dev/null; true');
		expect(OLD_NODE_CARRY).toContain('/^WINDLET_PINNED=/s/WINDLET_/BEST_PEER_MEMBER_/g');
		expect(OLD_NODE_MOVE).toContain('keeping its node and key');
		expect(OLD_NODE_HELPER).toContain('best-peer-disk.socket.d/windlet.conf');
		expect(OLD_NODE_CARRY).toContain('s/^WINDLET_URL=/BEST_PEER_MEMBER_DOOR=/');
		expect(OLD_NODE_CARRY).toContain('/var/lib/windlet-node}/$n.key');
		expect(OLD_NODE_CARRY).not.toContain('. /etc/windlet-node/env');
		expect(OLD_NODE_CARRY).toContain('BEST_PEER_MEMBER_RELEASES=%s');
		expect(OLD_NODE_CARRY).toContain('BEST_PEER_MEMBER_DOOR_REGISTRY=registry.windlet.io');
		expect(OLD_NODE_CARRY).toContain('https://github.com/behavioralstate/best-peer/releases/latest/download');
	});

	it("fill the node's env file from the answer that registered it: the platform's origin, the account, the node, its key, and the service's data", () => {
		expect(nodeEnvFile(NODE_REGISTERED.answer)).toBe(
			[
				'BEST_PEER_MEMBER_DOOR=http://localhost:5180',
				'BEST_PEER_MEMBER_ACCOUNT=00000000-0000-4000-8000-000000000001',
				'BEST_PEER_MEMBER_NODE=lab-a',
				'BEST_PEER_MEMBER_NODE_KEY=fake-node-key-not-a-secret',
				'BEST_PEER_MEMBER_DATA=/var/lib/best-peer-member',
				'BEST_PEER_MEMBER_RELEASES=https://github.com/behavioralstate/best-peer/releases/latest/download'
			].join('\n')
		);
	});

	it('take the platform from the endpoint the answer names', () => {
		const prod = { ...NODE_REGISTERED.answer, endpoint: 'https://windlet.io/api/best/tenants/acct-1', tenant_id: 'acct-1' };
		expect(nodeEnvFile(prod)?.split('\n').slice(0, 2)).toEqual(['BEST_PEER_MEMBER_DOOR=https://windlet.io', 'BEST_PEER_MEMBER_ACCOUNT=acct-1']);
	});

	it('name the platform\'s registry when the answer gives it, and none otherwise', () => {
		expect(nodeEnvFile({ ...NODE_REGISTERED.answer, door_registry: 'registry.windlet.io' })?.split('\n').at(-1)).toBe('BEST_PEER_MEMBER_DOOR_REGISTRY=registry.windlet.io');
		expect(nodeEnvFile({ ...NODE_REGISTERED.answer, door_registry: null })).not.toContain('DOOR_REGISTRY');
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
