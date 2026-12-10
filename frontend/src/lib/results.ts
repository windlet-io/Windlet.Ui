import MarkdownIt from 'markdown-it';
import type { DOMPurify } from 'dompurify';

export const RESULTS_MAX_BYTES = 256 * 1024;
export const RESULTS_IMAGES_MOST = 24;
export const RESULTS_IMAGE_MAX_BYTES = 20 * 1024 * 1024;

const LINK = /^(?:https?:\/\/|mailto:)/i;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const PATH_MAX = 256;
const IMAGES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'strong', 'em', 's', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a', 'img'];
const ATTRS = ['href', 'target', 'rel', 'alt', 'title', 'start', 'data-output-path'];

export function resultsBytesOf(markdown: string): number {
	return new TextEncoder().encode(markdown).length;
}

export async function resultsFileOf(file: File): Promise<{ markdown: string } | { problem: string }> {
	if (!file.name.toLowerCase().endsWith('.md')) return { problem: `${file.name} is not a Markdown file: results are a .md file.` };
	if (file.size > RESULTS_MAX_BYTES) return { problem: `${file.name} is over 256 KiB, the most results can hold.` };
	let markdown: string;
	try {
		markdown = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
	} catch {
		return { problem: `${file.name} is not UTF-8 text.` };
	}
	if (markdown.trim().length === 0) return { problem: `${file.name} is empty.` };
	if (resultsBytesOf(markdown) > RESULTS_MAX_BYTES) return { problem: `${file.name} is over 256 KiB, the most results can hold.` };
	return { markdown };
}

export function readKeyOf(at: { path: string; ended: boolean; outputState: string | null; setAt: string | null }): string {
	return JSON.stringify([at.path, at.ended, at.outputState, at.setAt]);
}

export function unreadNote(unread: string | null): string | null {
	const why = unread?.trim().replace(/\.+$/, '') ?? '';
	return why.length === 0 ? null : `The run left a results.md that is not shown: ${why}.`;
}

export function outputPathOf(link: string): string | null {
	if (link.length === 0 || link.length > PATH_MAX * 3 || SCHEME.test(link) || /[?#\\]/.test(link) || link.startsWith('/')) return null;
	let path: string;
	try {
		path = decodeURIComponent(link);
	} catch {
		return null;
	}
	const parts = path.split('/').filter((p) => p !== '.');
	if (parts.length === 0 || parts.some((p) => p === '' || p === '..') || /[\\\0]/.test(path) || SCHEME.test(path)) return null;
	const clean = parts.join('/');
	return clean.length <= PATH_MAX ? clean : null;
}

export function imageMimeOf(path: string): string | null {
	const dot = path.lastIndexOf('.');
	return dot < 0 ? null : (IMAGES[path.slice(dot + 1).toLowerCase()] ?? null);
}

const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
md.validateLink = () => true;

md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
	const token = tokens[idx]!;
	const href = String(token.attrGet('href') ?? '');
	if (!LINK.test(href)) {
		token.hidden = true;
		const close = tokens.find((t, i) => i > idx && t.type === 'link_close' && t.level === token.level);
		if (close) close.hidden = true;
		return '';
	}
	token.attrs = [['href', href], ['target', '_blank'], ['rel', 'noopener noreferrer nofollow']];
	return self.renderToken(tokens, idx, options);
};

md.renderer.rules.link_close = (tokens, idx, options, _env, self) => (tokens[idx]!.hidden ? '' : self.renderToken(tokens, idx, options));

md.renderer.rules.image = (tokens, idx, options, env, self) => {
	const token = tokens[idx]!;
	const alt = self.renderInlineAsText(token.children ?? [], options, env);
	const path = outputPathOf(String(token.attrGet('src') ?? ''));
	if (path === null || imageMimeOf(path) === null) return md.utils.escapeHtml(alt);
	return `<img alt="${md.utils.escapeHtml(alt)}" data-output-path="${md.utils.escapeHtml(path)}">`;
};

export function renderResults(markdown: string, purify: DOMPurify): string {
	return purify.sanitize(md.render(markdown), {
		ALLOWED_TAGS: TAGS,
		ALLOWED_ATTR: ATTRS,
		ADD_ATTR: ['target'],
		ADD_URI_SAFE_ATTR: ['target', 'rel', 'start'],
		ALLOWED_URI_REGEXP: LINK
	});
}
