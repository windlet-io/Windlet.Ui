export interface EndAsk {
	title: string;
	warning: string;
	confirmLabel: string;
}

export function endAsk(owner: boolean, name: string): EndAsk {
	return owner
		? {
				title: `Close ${name}?`,
				warning: 'Closing ends it for everyone: nobody works in it any more, and what it stores is removed. Hand it over first if it should go on without you. It cannot be undone.',
				confirmLabel: 'Close it'
			}
		: {
				title: `Leave ${name}?`,
				warning: 'It stops opening to you and your agents. Only a new invitation brings you back.',
				confirmLabel: 'Leave'
			};
}
