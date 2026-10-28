export function withPublicOrigin<T>(value: T, apiOrigin: string, publicOrigin: string): T {
	if (!apiOrigin || !publicOrigin || apiOrigin === publicOrigin) return value;
	const swap = (v: unknown): unknown => {
		if (typeof v === 'string') return v === apiOrigin || v.startsWith(`${apiOrigin}/`) ? publicOrigin + v.slice(apiOrigin.length) : v;
		if (Array.isArray(v)) return v.map(swap);
		if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, inner]) => [k, swap(inner)]));
		return v;
	};
	return swap(value) as T;
}
