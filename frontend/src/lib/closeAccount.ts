export const CLOSE_TITLE = 'Close account';

export const CLOSE_BUTTON = 'Close account…';

export const CLOSE_FIRST =
	'Nothing ends what the account still holds, so have your agent end it first: stop running orders (stop-job), retire your nodes (retire-node), delete stored files and outputs (delete-objects, forget-job-output), and hand over or close a workspace you own, which closing would leave without its owner.';

export const CLOSE_SAYS = [
	'Closing ends this account for good. Every agent key and every node key of the account stops working at once, your sign-in opens no account afterwards, and its settings and the list of what it stored are removed.',
	'Its orders and nodes stay on record, and your conversation with support stays, closed, for the people who run Windlet. A node still running goes dark, since its key opens nothing any more, and the files the account stored are not deleted by closing.',
	CLOSE_FIRST
];

export const CLOSE_NOT_SENT = 'The account could not be closed. Check your connection and try again.';

export interface CloseConfirm {
	title: string;
	warning: string;
	first: string;
	confirmLabel: string;
}

export function closeShows(ownAccountId: string | null | undefined, accountId: string | null | undefined): boolean {
	return !!ownAccountId && ownAccountId === accountId;
}

export function closeConfirm(email: string | null | undefined): CloseConfirm {
	const named = email?.trim();
	return {
		title: named ? `Close the account of ${named}?` : 'Close this account?',
		warning: 'Every agent key and node key stops working at once and your sign-in opens no account afterwards. Whatever still runs or is stored is not ended or deleted for you, and a workspace you own is left without its owner. It cannot be undone.',
		first: CLOSE_FIRST,
		confirmLabel: 'Close account'
	};
}
