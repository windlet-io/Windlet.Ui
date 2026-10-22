export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PEER_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function isUuid(value: unknown): value is string {
	return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function isPeerName(value: unknown): value is string {
	return typeof value === 'string' && PEER_NAME_PATTERN.test(value);
}
