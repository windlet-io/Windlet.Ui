import type { SupportMessage } from './apiTypes';

export const SUPPORT_MESSAGE_MAX = 4000;

const TRAIL_MAX = 20;
const TRAIL_LINE_MAX = 160;
const CONTEXT_VALUE_MAX = 300;

let trail: string[] = [];

export function recordAction(action: string, at = new Date()): void {
	trail = [...trail, `${at.toTimeString().slice(0, 8)} ${action}`.slice(0, TRAIL_LINE_MAX)].slice(-TRAIL_MAX);
}

export function currentTrail(): string[] {
	return trail;
}

export function forgetTrail(): void {
	trail = [];
}

export function browserOf(userAgent: string): string {
	const name = /Edg\//.test(userAgent) ? 'Edge' : /OPR\//.test(userAgent) ? 'Opera' : /Firefox\//.test(userAgent) ? 'Firefox' : /Chrome\//.test(userAgent) ? 'Chrome' : /Safari\//.test(userAgent) ? 'Safari' : '';
	const version = userAgent.match(/(?:Edg|OPR|Firefox|Chrome|Version)\/(\d+)/)?.[1] ?? '';
	const os = /Windows NT/.test(userAgent) ? 'Windows' : /(iPhone|iPad)/.test(userAgent) ? 'iOS' : /Mac OS X/.test(userAgent) ? 'macOS' : /Android/.test(userAgent) ? 'Android' : /Linux/.test(userAgent) ? 'Linux' : '';
	return [name && `${name}${version ? ` ${version}` : ''}`, os].filter(Boolean).join(' on ') || userAgent.slice(0, 120);
}

export function contextOf(facts: Record<string, string | null | undefined>): Record<string, string> {
	const context: Record<string, string> = {};
	for (const [key, value] of Object.entries(facts)) {
		const clean = (value ?? '').trim();
		if (clean) context[key] = clean.slice(0, CONTEXT_VALUE_MAX);
	}
	return context;
}

export function withPending(messages: SupportMessage[], pending: SupportMessage[]): SupportMessage[] {
	const told = new Set(messages.map((m) => m.id.toLowerCase()));
	return [...messages, ...pending.filter((p) => !told.has(p.id.toLowerCase()))];
}

export function laterOf(one: string | null, other: string | null): string | null {
	if (!one || !other) return one ?? other;
	return Date.parse(other) > Date.parse(one) ? other : one;
}

export function draftAfterRefusal(words: string, typedSince: string): string {
	return typedSince ? `${words}\n${typedSince}` : words;
}

export function idForWords(refused: { id: string; text: string } | null, text: string, mint: () => string): string {
	return refused?.text === text ? refused.id : mint();
}

export function isUnread(lastAuthor: string | null, lastMessageAt: string | null, readAt: string | null): boolean {
	if (lastAuthor !== 'support' || !lastMessageAt) return false;
	return !readAt || Date.parse(lastMessageAt) > Date.parse(readAt);
}
