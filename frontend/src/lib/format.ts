const LOCALE = 'en-GB';

const moneyFormats = new Map<string, Intl.NumberFormat>();

function moneyFormat(currency: string, minDigits: number, maxDigits: number): Intl.NumberFormat {
	const key = `${currency}:${minDigits}:${maxDigits}`;
	let f = moneyFormats.get(key);
	if (!f) {
		f = new Intl.NumberFormat(LOCALE, {
			style: 'currency',
			currency,
			minimumFractionDigits: minDigits,
			maximumFractionDigits: maxDigits
		});
		moneyFormats.set(key, f);
	}
	return f;
}

export function formatMoney(amount: number, currency: string): string {
	const small = amount !== 0 && Math.abs(amount) < 0.1;
	return moneyFormat(currency, 2, small ? 4 : 2).format(amount);
}

export function formatPrice(amount: number, currency: string): string {
	return moneyFormat(currency, 2, 6).format(amount);
}

export function formatPercent(ratio: number): string {
	return new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1 }).format(ratio);
}

export function formatNumber(n: number, maxDigits = 1): string {
	return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: maxDigits }).format(n);
}

export function formatDuration(seconds: number): string {
	const s = Math.max(0, Math.floor(seconds));
	const d = Math.floor(s / 86400);
	const h = Math.floor((s % 86400) / 3600);
	const m = Math.floor((s % 3600) / 60);
	const sec = s % 60;
	const pad = (n: number) => String(n).padStart(2, '0');
	if (d > 0) return `${d}d ${h}h`;
	if (h > 0) return `${h}h ${pad(m)}m`;
	if (m > 0) return `${m}m ${pad(sec)}s`;
	return `${sec}s`;
}

export function formatHours(seconds: number): string {
	return `${formatNumber(seconds / 3600, 1)} h`;
}

export function formatBytes(bytes: number): string {
	const gib = bytes / 1024 ** 3;
	if (gib >= 1) return `${formatNumber(gib, gib >= 10 ? 0 : 1)} GiB`;
	return `${formatNumber(bytes / 1024 ** 2, 0)} MiB`;
}

export function formatTime(iso: string | null): string {
	if (!iso) return '—';
	return new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function formatDate(iso: string | null): string {
	if (!iso) return '—';
	return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}

export function formatCompute(c: { api: string; version?: string }, floor = false): string {
	const api = c.api === 'cuda' ? 'CUDA' : c.api === 'rocm' ? 'ROCm' : c.api === 'cpu' ? 'CPU' : c.api;
	return c.version ? `${api} ${c.version}${floor ? '+' : ''}` : api;
}

export function shortId(id: string, length = 6): string {
	return id.length > length ? id.slice(0, length) : id;
}
