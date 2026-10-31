import type { AccountSetting } from './apiTypes';
import { formatTime } from './format';

export function settingLine(setting: AccountSetting, accountId: string): string {
	if (setting.is_default || setting.set_at === null) return `${setting.value}, the default: nobody has chosen yet.`;
	const by = setting.set_by === accountId ? 'by this account' : 'by the platform';
	return `${setting.value}, set ${by} ${formatTime(setting.set_at)}.`;
}

export function valueLabel(setting: AccountSetting, value: string): string {
	return value === setting.default ? `${value} (default)` : value;
}
