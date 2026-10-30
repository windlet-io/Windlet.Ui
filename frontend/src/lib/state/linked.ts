export function linkedTo(hash: string, anchor: string | undefined): boolean {
	return anchor !== undefined && anchor.length > 0 && hash.replace(/^#/, '') === anchor;
}

interface Linkable {
	location: { hash: string; href: string };
	addEventListener(type: string, listener: (event: Event) => void, capture?: boolean): void;
	removeEventListener(type: string, listener: (event: Event) => void, capture?: boolean): void;
}

export function openWhenLinked(anchor: string | undefined, open: () => void, target: Linkable): () => void {
	const onHash = () => {
		if (linkedTo(target.location.hash, anchor)) open();
	};
	const onClick = (event: Event) => {
		const link = (event.target as Element | null)?.closest?.('a[href]');
		const href = link?.getAttribute('href');
		if (!href) return;
		const to = new URL(href, target.location.href);
		if (to.pathname === new URL(target.location.href).pathname && linkedTo(to.hash, anchor)) open();
	};
	target.addEventListener('hashchange', onHash);
	target.addEventListener('click', onClick, true);
	return () => {
		target.removeEventListener('hashchange', onHash);
		target.removeEventListener('click', onClick, true);
	};
}
