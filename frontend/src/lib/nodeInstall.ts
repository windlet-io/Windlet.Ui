import type { NodeKeyIssued, OnboardingNeed } from './apiTypes';

export const NODE_INSTALL_URL = 'https://erske.upcloudobjects.com/windlet-releases/windlet-node/install.sh';
export const NODE_INSTALL_COMMAND = `curl -fsSL ${NODE_INSTALL_URL} | sudo sh`;
export const NODE_ENV_EDIT = 'sudoedit /etc/windlet-node/env';
export const NODE_START = 'sudo systemctl restart windlet-node';
export const NODE_LOG = 'journalctl -u windlet-node -n 20';
export const NODE_DATA = '/var/lib/windlet-node';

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
		`WINDLET_URL=${origin}`,
		`WINDLET_ACCOUNT=${issued.tenant_id}`,
		`WINDLET_NODE=${issued.node}`,
		`WINDLET_NODE_KEY=${issued.access_token}`,
		`WINDLET_DATA=${NODE_DATA}`
	].join('\n');
}

export function needLabel(need: OnboardingNeed): string {
	return need.model ?? 'Any of your own cards, ordered by model';
}
