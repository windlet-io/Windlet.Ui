import type { SupportMessage, SupportThread } from '#lib/apiTypes.js';
import { isUnread, laterOf } from '#lib/support.js';
import { readText, writeChoice } from './remembered';

const readKey = (accountId: string) => `support-read:${accountId}`;

class Support {
	open = $state(false);
	messages = $state.raw<SupportMessage[]>([]);
	loaded = $state(false);
	unavailable = $state(false);
	lastMessageAt = $state<string | null>(null);
	lastAuthor = $state<string | null>(null);
	readAt = $state<string | null>(null);
	unread = $derived(isUnread(this.lastAuthor, this.lastMessageAt, this.readAt));
}

export const support = new Support();

export function openSupport(): void {
	support.open = true;
}

export function closeSupport(): void {
	support.open = false;
}

export function holdThread(accountId: string, thread: SupportThread): void {
	support.messages = thread.messages;
	support.lastMessageAt = thread.last_message_at;
	support.lastAuthor = thread.last_author;
	support.readAt = laterOf(support.readAt, readText(readKey(accountId)));
	support.loaded = true;
	support.unavailable = false;
}

export function forgetThread(): void {
	support.messages = [];
	support.lastMessageAt = null;
	support.lastAuthor = null;
	support.readAt = null;
	support.loaded = false;
	support.unavailable = false;
}

export function markRead(accountId: string, at: string): void {
	support.readAt = at;
	writeChoice(readKey(accountId), at);
}
