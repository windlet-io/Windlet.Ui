import type { NodeKeyIssued } from './apiTypes';

export const NODE_INSTALL_URL = 'https://erske.upcloudobjects.com/windlet-releases/windlet-node/install.sh';
export const NODE_INSTALL_COMMAND = `curl -fsSL ${NODE_INSTALL_URL} | sudo sh`;
export const NODE_ENV_EDIT = 'sudoedit /etc/windlet-node/env';
export const NODE_START = 'sudo systemctl restart windlet-node';
export const NODE_LOG = 'journalctl -u windlet-node -n 20';
export const NODE_DATA = '/var/lib/windlet-node';

export function nodeEnvFile(issued: NodeKeyIssued): string {
	return [
		`WINDLET_URL=${new URL(issued.endpoint).origin}`,
		`WINDLET_ACCOUNT=${issued.tenant_id}`,
		`WINDLET_NODE=${issued.node}`,
		`WINDLET_NODE_KEY=${issued.access_token}`,
		`WINDLET_DATA=${NODE_DATA}`
	].join('\n');
}
