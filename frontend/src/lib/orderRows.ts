import type { Menu, Order, WorkspaceMember } from './apiTypes.js';
import { isOrderId } from './ids.js';
import { accountHref } from './navItems.js';
import { orderedAs, ownCard, receiptView, unpricedName } from './receipt.js';

export interface PlacedBy {
	who: string;
	how: string;
}

export function shortOrderId(id: string): string {
	return id.length > 8 ? id.slice(0, 8) : id;
}

export interface InputLink {
	key: string;
	label: string;
	href: string | null;
	title: string;
}

const EARLIER = /^orders\/([^/]+)\/$/;

export function inputLinkOf(accountId: string, key: string): InputLink {
	if (key.startsWith('store:')) return { key, label: key.slice('store:'.length), href: null, title: "In your team's own store, read by the node; Windlet never holds it" };
	const earlier = EARLIER.exec(key)?.[1];
	if (earlier && isOrderId(earlier)) return { key, label: `order ${shortOrderId(earlier)}'s output`, href: accountHref(accountId, `orders/${earlier}`), title: 'The earlier order whose output it read' };
	return { key, label: key, href: `${accountHref(accountId, 'storage')}?under=${encodeURIComponent(key)}`, title: key.endsWith('/') ? 'The files under this prefix, in Storage' : 'This file, in Storage' };
}

export function imageName(image: string | null | undefined): string | null {
	if (!image) return null;
	const last = image.slice(image.lastIndexOf('/') + 1) || image;
	const at = last.indexOf('@');
	if (at < 0) return last;
	const digest = last.slice(at + 1);
	const colon = digest.indexOf(':');
	return `${last.slice(0, at)}@${digest.slice(colon + 1, colon + 13)}`;
}

export function argsLine(args: string[] | null | undefined): string | null {
	if (!args || args.length === 0) return null;
	return capped(args.map(shortArg).join(' '), 120);
}

export function argsText(args: string[] | null | undefined): string | null {
	if (!args || args.length === 0) return null;
	return args.map(quoted).join(' ');
}

function shortArg(arg: string): string {
	const path = /\s/.test(arg) ? null : /^([^/]*(?:\/\/[^/]*)?)(\/.*)$/.exec(arg);
	const parts = (path?.[2] ?? '').split('/');
	const short = path && arg.length > 32 && parts.length > 3 ? `${path[1]}…/${parts.slice(-2).join('/')}` : quoted(arg);
	return capped(short, 40);
}

function capped(text: string, most: number): string {
	const points = Array.from(text);
	return points.length > most ? `${points.slice(0, most - 1).join('')}…` : text;
}

function quoted(arg: string): string {
	return arg === '' || /\s/.test(arg) ? JSON.stringify(arg) : arg;
}

export function emailsOf(members: WorkspaceMember[] | null | undefined): Map<string, string | null> {
	return new Map((members ?? []).map((m) => [m.member_id, m.email]));
}

export function placedBy(o: Pick<Order, 'ordered_by' | 'ordered_by_kind' | 'ordered_by_key' | 'ordered_by_key_label'>, emails: Map<string, string | null>, me: string | null | undefined): PlacedBy | null {
	if (!o.ordered_by && !o.ordered_by_kind) return null;
	const mine = !!me && o.ordered_by === me;
	const who = mine ? 'You' : ((o.ordered_by ? emails.get(o.ordered_by) : null) ?? (o.ordered_by ? 'Another member' : 'Not recorded'));
	if (o.ordered_by_kind === 'person') return { who, how: 'On a page' };
	if (o.ordered_by_kind !== 'agent') return { who, how: '—' };
	const agent = mine ? 'Your agent' : 'Their agent';
	if (!o.ordered_by_key) return { who, how: agent };
	return { who, how: o.ordered_by_key_label ? `${agent}, key ${o.ordered_by_key_label}` : `${agent}, a key with no label` };
}

export function whyOf(o: Pick<Order, 'outcome' | 'reason'>): string | null {
	return o.reason && o.outcome && o.outcome !== 'finished' ? o.reason : null;
}

export function runningSub(live: number, running: number): string {
	return live > running ? `${live - running} more waiting or getting ready` : 'orders running on a card';
}

export function cardOf(o: Pick<Order, 'size' | 'asked' | 'receipt'>): string {
	if (!o.receipt) return orderedAs(o) ?? '—';
	return ownCard(o.receipt) ?? unpricedName(receiptView(o.receipt));
}

export function cardsFree(menu: Pick<Menu, 'own_models'> | null | undefined): { free: number; total: number } | null {
	const own = menu?.own_models ?? [];
	if (own.length === 0) return null;
	return { free: own.reduce((n, m) => n + m.devices_free, 0), total: own.reduce((n, m) => n + m.devices, 0) };
}
