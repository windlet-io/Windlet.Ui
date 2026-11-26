import type { NodeSetting, NodeSettings, NodeSettingsSaid } from './apiTypes';
import { formatLocale, formatMetric, formatNumber } from './format';

export interface SettingScale {
	one: string;
	many: string;
	factor: number;
	whole: boolean;
}

const GIB: SettingScale = { one: 'GiB', many: 'GiB', factor: 1024 ** 3, whole: false };
const SECONDS: SettingScale = { one: 'second', many: 'seconds', factor: 1, whole: true };
const SPANS: SettingScale[] = [
	{ one: 'day', many: 'days', factor: 86400, whole: false },
	{ one: 'hour', many: 'hours', factor: 3600, whole: false },
	{ one: 'minute', many: 'minutes', factor: 60, whole: false }
];
const COUNTS: Record<string, SettingScale> = {
	percent: { one: '%', many: '%', factor: 1, whole: true },
	cores: { one: 'core', many: 'cores', factor: 1, whole: true },
	processes: { one: 'process', many: 'processes', factor: 1, whole: true },
	files: { one: 'file', many: 'files', factor: 1, whole: true }
};
const ROOM_IN_A_SPAN = 10;
const MOST_DECIMALS = 12;

export function scaleOf(setting: Pick<NodeSetting, 'unit' | 'maximum'>, value: number | null): SettingScale {
	if (setting.unit === 'bytes') return GIB;
	if (setting.unit !== 'seconds') return COUNTS[setting.unit] ?? { one: setting.unit, many: setting.unit, factor: 1, whole: true };
	if (value === null || value <= 0) return SECONDS;
	return SPANS.find((s) => value % s.factor === 0 && setting.maximum / s.factor >= ROOM_IN_A_SPAN) ?? SECONDS;
}

export function fieldText(raw: number, scale: SettingScale): string {
	const exact = raw / scale.factor;
	if (scale.factor === 1) return String(raw);
	for (let decimals = 0; decimals <= MOST_DECIMALS; decimals += 1) {
		const text = exact.toFixed(decimals);
		if (Math.round(Number(text) * scale.factor) === raw) return text;
	}
	return String(exact);
}

function withUnit(amount: string, scale: SettingScale, one: boolean): string {
	if (scale.many === '%') return `${amount}%`;
	return `${amount} ${one ? scale.one : scale.many}`;
}

export function boundsText(setting: Pick<NodeSetting, 'minimum' | 'maximum'>, scale: SettingScale): string {
	return `Type a value between ${fieldText(setting.minimum, scale)} and ${withUnit(fieldText(setting.maximum, scale), scale, false)}.`;
}

function decimalOf(text: string): string | null {
	if (/^\d{1,3},\d{3}$/.test(text)) return null;
	const pointed = text.replace(',', '.');
	return /^(\d+(\.\d*)?|\.\d+)$/.test(pointed) ? pointed : null;
}

export function parseSetting(text: string, setting: Pick<NodeSetting, 'minimum' | 'maximum'>, scale: SettingScale): number | string {
	const trimmed = text.trim();
	const decimal = decimalOf(trimmed);
	if (decimal === null) return /^\d{1,3},\d{3}$/.test(trimmed) ? 'Write it without a comma: a comma and three digits could be a thousand or a fraction.' : 'Write a number, such as 1.5.';
	if (scale.whole && decimal.includes('.')) return `Write a whole number of ${scale.many === '%' ? 'percent' : scale.many}.`;
	const raw = Math.round(Number(decimal) * scale.factor);
	if (!Number.isSafeInteger(raw) || raw < setting.minimum || raw > setting.maximum) return boundsText(setting, scale);
	return raw;
}

export function settingNow(setting: Pick<NodeSetting, 'unit' | 'maximum'>, value: number | null, locale = formatLocale()): string {
	if (value === null) return 'not said';
	if (setting.unit === 'flag') return value === 1 ? 'On' : 'Off';
	const scale = scaleOf(setting, value);
	const amount = value / scale.factor;
	if (scale === GIB) return withUnit(amount > 0 && amount < 1 ? formatMetric(amount, locale) : formatNumber(amount, 2, locale), scale, false);
	return withUnit(formatNumber(amount, 2, locale), scale, amount === 1);
}

export function groupId(group: string): string {
	return group.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function settingsOfGroup(settings: NodeSetting[], group: string): NodeSetting[] {
	return settings.filter((s) => s.group === group);
}

export function pinnedApart(settings: NodeSetting[]): { changeable: NodeSetting[]; pinned: NodeSetting[] } {
	return { changeable: settings.filter((s) => !s.pinned), pinned: settings.filter((s) => s.pinned) };
}

export function draftDiffers(draft: string, recorded: string, asked: number | null | undefined): boolean {
	const typed = draft.trim();
	return typed !== '' && (asked !== undefined || typed !== recorded);
}

export function settingAlreadyAsked(value: number | null, set: number | null, sent: number | null | undefined): boolean {
	return value === (sent === undefined ? set : sent);
}

export function settingsNow(read: NodeSettings, said: NodeSettingsSaid | null | undefined): NodeSettings {
	if (said === undefined) return read;
	return {
		...read,
		takes_settings: said !== null,
		waiting: said?.waiting ?? false,
		settings: read.settings.map((s) => ({
			...s,
			value: said?.values[s.name] ?? null,
			pinned: said?.pinned.includes(s.name) ?? false,
			refused: said?.refused[s.name] ?? null
		}))
	};
}
