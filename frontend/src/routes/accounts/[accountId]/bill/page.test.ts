import { describe, expect, it } from 'vitest';
import { load } from './+page';

describe('the bill page', () => {
	it('is hidden, and leads to the account it was asked for', () => {
		let thrown: unknown;
		try {
			void load({ params: { accountId: 'acc' } } as unknown as Parameters<typeof load>[0]);
		} catch (err) {
			thrown = err;
		}
		expect(thrown).toMatchObject({ status: 307, location: '/accounts/acc' });
	});
});
