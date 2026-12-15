import type { NodeKeyIssued, OnboardingNeed } from './apiTypes';

export const NODE_RELEASES = 'https://github.com/behavioralstate/best-peer/releases/latest/download';
export const NODE_INSTALL_URL = `${NODE_RELEASES}/install-member.sh`;
export const OLD_NODE_STOP = 'sudo systemctl disable --now windlet-node windlet-node-upgrade.path';
export const NODE_INSTALL_COMMAND = `curl -fsSL ${NODE_INSTALL_URL} | sudo sh`;
export const NODE_ENV_EDIT = 'sudoedit /etc/best-peer-member/env';
export const NODE_START = 'sudo systemctl restart best-peer-member';
export const NODE_LOG = 'journalctl -u best-peer-member -n 20';
export const NODE_DATA = '/var/lib/best-peer-member';

function originOf(endpoint: unknown): string | null {
	if (typeof endpoint !== 'string') return null;
	try {
		const url = new URL(endpoint);
		return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
	} catch {
		return null;
	}
}

export function nodeEnvFile(issued: NodeKeyIssued): string | null {
	const origin = originOf(issued.endpoint);
	if (!origin || typeof issued.tenant_id !== 'string' || !issued.tenant_id || typeof issued.node !== 'string' || !issued.node) return null;
	return [
		`BEST_PEER_MEMBER_DOOR=${origin}`,
		`BEST_PEER_MEMBER_ACCOUNT=${issued.tenant_id}`,
		`BEST_PEER_MEMBER_NODE=${issued.node}`,
		`BEST_PEER_MEMBER_NODE_KEY=${issued.access_token}`,
		`BEST_PEER_MEMBER_DATA=${NODE_DATA}`,
		`BEST_PEER_MEMBER_RELEASES=${NODE_RELEASES}`
	].join('\n');
}

export function needLabel(need: OnboardingNeed): string {
	return need.model ?? 'Any of your own cards, ordered by model';
}
