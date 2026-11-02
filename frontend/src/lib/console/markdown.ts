export type Inline = { kind: 'text'; text: string } | { kind: 'strong'; text: string } | { kind: 'code'; text: string } | { kind: 'link'; text: string; href: string };

export type Block = { kind: 'p'; parts: Inline[] } | { kind: 'ul' | 'ol'; items: Inline[][] } | { kind: 'pre'; text: string };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;
const FENCE = /^\s*```/;

const opensBlock = (line: string) => BULLET.test(line) || NUMBER.test(line) || HEADING.test(line) || FENCE.test(line);

export function blocks(source: string): Block[] {
	const out: Block[] = [];
	const lines = source.replace(/\r\n?/g, '\n').split('\n');
	let i = 0;
	const at = (n: number) => lines[n] ?? '';
	while (i < lines.length) {
		const line = at(i);
		if (FENCE.test(line)) {
			const code: string[] = [];
			i++;
			while (i < lines.length && !FENCE.test(at(i))) code.push(at(i++));
			i++;
			out.push({ kind: 'pre', text: code.join('\n') });
		} else if (HEADING.test(line)) {
			out.push({ kind: 'p', parts: [{ kind: 'strong', text: line.replace(HEADING, '$1').trim() }] });
			i++;
		} else if (BULLET.test(line) || NUMBER.test(line)) {
			const ordered = !BULLET.test(line);
			const pattern = ordered ? NUMBER : BULLET;
			const items: Inline[][] = [];
			while (i < lines.length && pattern.test(at(i))) items.push(inline(at(i++).replace(pattern, '$1')));
			out.push({ kind: ordered ? 'ol' : 'ul', items });
		} else if (!line.trim()) {
			i++;
		} else {
			const paragraph: string[] = [];
			while (i < lines.length && at(i).trim() && !opensBlock(at(i))) paragraph.push(at(i++).trim());
			out.push({ kind: 'p', parts: inline(paragraph.join(' ')) });
		}
	}
	return out;
}

export function inline(text: string): Inline[] {
	const parts: Inline[] = [];
	const pattern = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
	let last = 0;
	let m: RegExpExecArray | null;
	while ((m = pattern.exec(text))) {
		if (m.index > last) parts.push({ kind: 'text', text: text.slice(last, m.index) });
		if (m[1] !== undefined) parts.push({ kind: 'strong', text: m[1] });
		else if (m[2] !== undefined) parts.push({ kind: 'code', text: m[2] });
		else if (m[3] !== undefined && m[4] !== undefined && safeHref(m[4])) parts.push({ kind: 'link', text: m[3], href: m[4] });
		else parts.push({ kind: 'text', text: m[0] });
		last = pattern.lastIndex;
	}
	if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) });
	return parts;
}

export function safeHref(href: string): boolean {
	return /^\/(?![/\\])[^\\]*$/.test(href) || /^https?:\/\/[^\\]*$/i.test(href);
}
