import type { NodeKeyIssued, OnboardingNeed } from './apiTypes';

export const NODE_RELEASES = 'https://github.com/windlet-io/Windlet.Node/releases/latest/download';
export const NODE_INSTALL_URL = `${NODE_RELEASES}/install-member.sh`;
export const OLD_NODE_STOP = 'sudo systemctl disable --now windlet-node; sudo systemctl disable --now windlet-node-upgrade.path 2>/dev/null; true';
export const OLD_NODE_HELPER =
	'sudo rm -f /etc/systemd/system/best-peer-disk.socket.d/windlet.conf /etc/systemd/system/best-peer-disk@.service.d/windlet.conf && sudo systemctl daemon-reload';
export const OLD_NODE_CARRY = `sudo sh -c 'install -d -m 0700 /etc/windlet-node-member && umask 077 && e=/etc/windlet-node/env && v() { sed -n "s/^$1=//p" $e | tail -n 1; } && n=$(v WINDLET_NODE) && d=$(v WINDLET_DATA) && key=$(v WINDLET_NODE_KEY) && key=\${key:-$(cat "\${d:-/var/lib/windlet-node}/$n.key")} && [ -n "$key" ] && sed -e "/^WINDLET_\\(ONBOARDING_TOKEN\\|NODE_KEY\\|DATA\\|RELEASES\\)=/d" -e "s/^WINDLET_URL=/WINDLET_NODE_MEMBER_DOOR=/" -e "/^WINDLET_PINNED=/s/WINDLET_/WINDLET_NODE_MEMBER_/g" -e "/^WINDLET_NODE_MEMBER_/!s/^WINDLET_/WINDLET_NODE_MEMBER_/" $e > /etc/windlet-node-member/env && printf "WINDLET_NODE_MEMBER_NODE_KEY=%s\\nWINDLET_NODE_MEMBER_DATA=/var/lib/windlet-node-member\\nWINDLET_NODE_MEMBER_RELEASES=%s\\nWINDLET_NODE_MEMBER_DOOR_REGISTRY=registry.windlet.io\\n" "$key" "${NODE_RELEASES}" >> /etc/windlet-node-member/env'`;
export const OLD_NODE_MOVE = 'A machine that still runs the earlier node, Windlet.Node, is moved over instead, keeping its node and key:';
export const OLD_NODE_GUIDE = 'Move a machine from Windlet.Node';
export const NODE_INSTALL_COMMAND = `curl -fsSL ${NODE_INSTALL_URL} | sudo sh`;
export const NODE_ENV_EDIT = 'sudoedit /etc/windlet-node-member/env';
export const NODE_START = 'sudo systemctl restart windlet-node-member';
export const NODE_LOG = 'journalctl -u windlet-node-member -n 20';
export const NODE_DATA = '/var/lib/windlet-node-member';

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
		`WINDLET_NODE_MEMBER_DOOR=${origin}`,
		`WINDLET_NODE_MEMBER_ACCOUNT=${issued.tenant_id}`,
		`WINDLET_NODE_MEMBER_NODE=${issued.node}`,
		`WINDLET_NODE_MEMBER_NODE_KEY=${issued.access_token}`,
		`WINDLET_NODE_MEMBER_DATA=${NODE_DATA}`,
		`WINDLET_NODE_MEMBER_RELEASES=${NODE_RELEASES}`,
		...(issued.door_registry ? [`WINDLET_NODE_MEMBER_DOOR_REGISTRY=${issued.door_registry}`] : [])
	].join('\n');
}

export function needLabel(need: OnboardingNeed): string {
	return need.model ?? 'Any of your own cards, ordered by model';
}
