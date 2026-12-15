import type { NodeKeyIssued, OnboardingNeed } from './apiTypes';

export const NODE_RELEASES = 'https://github.com/behavioralstate/best-peer/releases/latest/download';
export const NODE_INSTALL_URL = `${NODE_RELEASES}/install-member.sh`;
export const OLD_NODE_STOP = 'sudo systemctl disable --now windlet-node; sudo systemctl disable --now windlet-node-upgrade.path 2>/dev/null; true';
export const OLD_NODE_HELPER =
	'sudo rm -f /etc/systemd/system/best-peer-disk.socket.d/windlet.conf /etc/systemd/system/best-peer-disk@.service.d/windlet.conf && sudo systemctl daemon-reload';
export const OLD_NODE_CARRY = `sudo sh -c 'install -d -m 0700 /etc/best-peer-member && umask 077 && e=/etc/windlet-node/env && v() { sed -n "s/^$1=//p" $e | tail -n 1; } && n=$(v WINDLET_NODE) && d=$(v WINDLET_DATA) && key=$(v WINDLET_NODE_KEY) && key=\${key:-$(cat "\${d:-/var/lib/windlet-node}/$n.key")} && [ -n "$key" ] && sed -e "/^WINDLET_\\(ONBOARDING_TOKEN\\|NODE_KEY\\|DATA\\|RELEASES\\)=/d" -e "s/^WINDLET_URL=/BEST_PEER_MEMBER_DOOR=/" -e "/^WINDLET_PINNED=/s/WINDLET_/BEST_PEER_MEMBER_/g" -e "s/^WINDLET_/BEST_PEER_MEMBER_/" $e > /etc/best-peer-member/env && printf "BEST_PEER_MEMBER_NODE_KEY=%s\\nBEST_PEER_MEMBER_DATA=/var/lib/best-peer-member\\nBEST_PEER_MEMBER_RELEASES=%s\\nBEST_PEER_MEMBER_DOOR_REGISTRY=registry.windlet.io\\n" "$key" "${NODE_RELEASES}" >> /etc/best-peer-member/env'`;
export const OLD_NODE_MOVE = 'A machine that still runs the earlier node, Windlet.Node, is moved over instead, keeping its node and key:';
export const OLD_NODE_GUIDE = 'Move a machine from Windlet.Node';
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
		`BEST_PEER_MEMBER_RELEASES=${NODE_RELEASES}`,
		...(issued.door_registry ? [`BEST_PEER_MEMBER_DOOR_REGISTRY=${issued.door_registry}`] : [])
	].join('\n');
}

export function needLabel(need: OnboardingNeed): string {
	return need.model ?? 'Any of your own cards, ordered by model';
}
