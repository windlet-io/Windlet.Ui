import { describe, expect, it } from 'vitest';
import { CLOSE_SAYS, closeConfirm, closeShows } from './closeAccount';

const ME = '00000000-0000-4000-8000-000000000001';
const WORKSPACE = '00000000-0000-4000-8000-000000000002';

describe('the Close account card', () => {
	it("shows on the signed-in person's own account", () => {
		expect(closeShows(ME, ME)).toBe(true);
	});

	it('never shows on a workspace, to an anonymous visitor or before the account is read', () => {
		expect(closeShows(ME, WORKSPACE)).toBe(false);
		expect(closeShows('', '')).toBe(false);
		expect(closeShows(null, ME)).toBe(false);
		expect(closeShows(undefined, undefined)).toBe(false);
		expect(closeShows(ME, undefined)).toBe(false);
	});

	it('says what closing does, what stays and what to end first, without saying the platform checks it', () => {
		const words = CLOSE_SAYS.join(' ');
		expect(CLOSE_SAYS).toHaveLength(3);
		expect(words).toMatch(/Every agent key and every node key of the account stops working at once/);
		expect(words).toMatch(/sign-in opens no account/);
		expect(words).toMatch(/orders and nodes stay on record/);
		expect(words).toMatch(/A node still running goes dark/);
		expect(words).toMatch(/are not deleted by closing/);
		expect(words).toMatch(/conversation with support stays, closed/);
		expect(words).toMatch(/Nothing ends what the account still holds/);
		for (const command of ['stop-job', 'retire-node', 'delete-objects', 'forget-job-output']) expect(words).toContain(command);
		for (const command of ['stop-job', 'retire-node', 'delete-objects', 'forget-job-output']) expect(closeConfirm(null).first).toContain(command);
		expect(words).toMatch(/hand over or close a workspace you own/);
		expect(words).not.toMatch(/with Stop/);
	});
});

describe('the confirmation of a close', () => {
	it("names the account's email and says it cannot be undone", () => {
		const asked = closeConfirm(' ada@example.test ');
		expect(asked.title).toBe('Close the account of ada@example.test?');
		expect(asked.warning).toMatch(/cannot be undone/);
		expect(asked.warning).toMatch(/node key/);
		expect(asked.warning).toMatch(/workspace you own is left without its owner/);
		expect(asked.confirmLabel).toBe('Close account');
	});

	it('asks of this account when it has no email', () => {
		expect(closeConfirm(null).title).toBe('Close this account?');
		expect(closeConfirm('  ').title).toBe('Close this account?');
		expect(closeConfirm(undefined).warning).toMatch(/cannot be undone/);
	});
});
