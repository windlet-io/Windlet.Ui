export const CLOSE_TITLE = 'Close account';

export const CLOSE_BUTTON = 'Close account…';

export const CLOSE_SAYS = [
	'Closing ends this account for good. Every agent key stops working at once, your sign-in opens no account afterwards, and its settings and the list of what it stored are removed.',
	'Its orders and nodes stay until they end, and your conversation with support stays, closed, for the people who run Windlet.',
	'Nothing checks what the account still holds, so end first what you care about: stop a running order with Stop, have your agent retire your nodes, and delete your stored files.'
];

export const CLOSE_NOT_SENT = 'The account could not be closed. Check your connection and try again.';

export interface CloseConfirm {
	title: string;
	warning: string;
	confirmLabel: string;
}

export function closeShows(ownAccountId: string | null | undefined, accountId: string | null | undefined): boolean {
	return !!ownAccountId && ownAccountId === accountId;
}

export function closeConfirm(email: string | null | undefined): CloseConfirm {
	const named = email?.trim();
	return {
		title: named ? `Close the account of ${named}?` : 'Close this account?',
		warning: 'Every agent key stops working at once and your sign-in opens no account afterwards. Whatever still runs or is stored is not ended for you. It cannot be undone.',
		confirmLabel: 'Close account'
	};
}
